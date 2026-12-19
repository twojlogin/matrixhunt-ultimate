import os
import secrets
from urllib.parse import urlsplit

try:
    from config import MH_PUBLIC
except Exception:
    from backend.config import MH_PUBLIC


def session_secret(base_dir):
    """Signing key for the login cookie. Env wins; otherwise a file created
    once with owner-only permissions, sealed by the vault when unlocked.
    Never hardcoded, never logged.

    Three ways this used to end up with an EMPTY key, which signs happily and
    lets anyone mint a valid mh_session as any SteamID:
      * a crash between write_bytes truncation and write left a 0-byte file,
        and vault.unseal(b"") falls through to the legacy passthrough -> b""
      * a corrupt sealed file raised Fernet's InvalidToken, which is NOT a
        ValueError, so it escaped and killed startup instead of falling back
      * the file was written before chmod, leaving a window at 0644
    So: atomic write via temp+replace, reject anything short, catch broadly.
    """
    import tempfile
    if os.environ.get("MH_SECRET_KEY"):
        return os.environ["MH_SECRET_KEY"]
    try:
        from vault import vault
    except Exception:
        from backend.vault import vault
    path = base_dir / ".session_secret"
    try:
        if path.exists():
            stored = vault.unseal(path.read_bytes()).decode("utf-8", "replace").strip()
            if stored:
                return stored
            print("[session_secret] stored secret is empty - generating a fresh one")
            return secrets.token_hex(32)
        secret = secrets.token_hex(32)
        # Create with 0600 from the start, then rename: os.replace is atomic,
        # so a crash can never leave a truncated secret behind.
        fd, tmp = tempfile.mkstemp(dir=str(base_dir), prefix=".session_secret.")
        try:
            os.fchmod(fd, 0o600)
            with os.fdopen(fd, "wb") as fh:
                fh.write(vault.seal(secret.encode("utf-8")))
            os.replace(tmp, path)
        except Exception:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise
        return secret
    except Exception:
        # Locked vault, corrupt file, unreadable disk: fresh ephemeral key.
        # Sessions from before the restart simply invalidate - safe default.
        return secrets.token_hex(32)


def make_api_token():
    """Mutation token (Jupyter-style). Env wins, else random per boot -
    printed nowhere, fetched by the same-origin UI via /api/client-config."""
    return os.environ.get("MH_API_TOKEN") or secrets.token_hex(16)


def is_loopback_host(host):
    if not host or "," in host:
        return False
    try:
        authority = urlsplit("//" + host)
        name = authority.hostname
        port = authority.port
    except ValueError:
        return False
    if not name or (port is not None and not 1 <= port <= 65535):
        return False
    if name.lower() == "localhost":
        return True
    import ipaddress
    try:
        address = ipaddress.ip_address(name)
        mapped = getattr(address, "ipv4_mapped", None)
        return address.is_loopback or bool(mapped and mapped.is_loopback)
    except ValueError:
        return False


def is_loopback_client(request):
    client = request.client
    if not client or not client.host:
        return False
    import ipaddress
    try:
        address = ipaddress.ip_address(client.host.split("%", 1)[0])
        mapped = getattr(address, "ipv4_mapped", None)
        return address.is_loopback or bool(mapped and mapped.is_loopback)
    except ValueError:
        return False


def token_ok(candidate, api_token):
    """Constant-time compare, so a wrong token cannot be discovered by
    timing the response."""
    import hmac as _hmac
    return _hmac.compare_digest(candidate, api_token)


def is_own_origin(origin, request, mh_public=MH_PUBLIC):
    try:
        parsed_origin = urlsplit(origin)
        request_host = urlsplit("//" + request.headers.get("host", ""))
        origin_host = parsed_origin.hostname
        host = request_host.hostname
        origin_port = parsed_origin.port
        host_port = request_host.port
    except ValueError:
        return False
    if (parsed_origin.username is not None or parsed_origin.password is not None
            or parsed_origin.path not in ("", "/")
            or parsed_origin.query or parsed_origin.fragment
            or not origin_host or not host or origin_host.lower() != host.lower()):
        return False
    if host_port is not None:
        if origin_port != host_port:
            return False
    elif origin_port not in (None, 80, 443):
        return False
    if mh_public:
        return parsed_origin.scheme in ("http", "https")
    expected_port = request.url.port or (443 if request.url.scheme == "https" else 80)
    actual_port = origin_port or (443 if parsed_origin.scheme == "https" else 80)
    return parsed_origin.scheme == request.url.scheme and actual_port == expected_port


def create_api_guard(*, api_token=None, mh_public=MH_PUBLIC, get_api_token=None, get_mh_public=None):
    """DNS-rebinding + CSRF guard for the API, and the ONLY place CORS is
    granted. Predictable loopback ports are trivially probed, so:

      * local mode checks both the actual peer address and loopback Host
      * state-changing calls need the per-boot token (header, or the
        server-generated form action for proxied forms)
      * browser API calls must be same-origin; proxy GETs also require a
        same-origin Fetch Metadata signal when Origin is omitted
    """
    def _api_token():
        return get_api_token() if get_api_token is not None else api_token

    def _mh_public():
        return get_mh_public() if get_mh_public is not None else mh_public

    async def _api_guard(request, call_next):
        public = bool(_mh_public())
        token_value = _api_token()
        if request.url.path.startswith("/api/"):
            from fastapi.responses import JSONResponse
            # Tryb publiczny (MH_PUBLIC=1): aplikacja tylko-do-odczytu.
            if public and request.method in ("POST", "PUT", "PATCH", "DELETE"):
                return JSONResponse({"error": "read-only mode (MH_PUBLIC=1)"}, status_code=403)
            if not public:
                if not is_loopback_client(request):
                    return JSONResponse({"error": "loopback client only"}, status_code=403)
                if not is_loopback_host(request.headers.get("host")):
                    return JSONResponse({"error": "loopback host only"}, status_code=403)

            origin = request.headers.get("origin")
            fetch_site = request.headers.get("sec-fetch-site", "").lower()
            same_origin = bool(origin and is_own_origin(origin, request, public))
            if origin and not same_origin:
                return JSONResponse({"error": "cross-origin blocked"}, status_code=403)
            if fetch_site and fetch_site not in ("same-origin", "none"):
                return JSONResponse({"error": "cross-origin blocked"}, status_code=403)

            token = request.headers.get("x-mh-token", "")
            if not token and request.url.path == "/api/clean":
                token = request.query_params.get("token", "")
            token_valid = bool(token and token_ok(token, token_value))

            # A proxy fetch stores upstream cookies, so even GET must prove that
            # the caller is this app's page, not a cross-site image/iframe.
            if (request.url.path in ("/api/clean", "/api/img")
                    and request.method == "GET"
                    and not (same_origin or fetch_site == "same-origin" or token_valid)):
                return JSONResponse({"error": "same-origin proxy request required"}, status_code=403)

            if request.method not in ("GET", "HEAD", "OPTIONS"):
                if not token_valid:
                    return JSONResponse({"error": "missing or bad api token"}, status_code=403)
            if (public and not (same_origin or fetch_site == "same-origin"
                                    or token_valid)):
                return JSONResponse({"error": "same-origin or api token required"}, status_code=403)
        response = await call_next(request)
        origin = request.headers.get("origin")
        if origin and is_own_origin(origin, request, public):
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
            if request.method == "OPTIONS" and request.url.path.startswith("/api/"):
                response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
                response.headers["Access-Control-Allow-Headers"] = "Content-Type, X-MH-Token"
                response.headers["Access-Control-Max-Age"] = "600"
        return response

    return _api_guard
