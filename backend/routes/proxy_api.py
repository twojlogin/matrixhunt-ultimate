import asyncio
from urllib.parse import urljoin, urlparse, urlsplit

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, JSONResponse

try:
    from cleaner import is_url_allowed, clean_html, MAX_BYTES, new_safe_session
except Exception:
    from backend.cleaner import is_url_allowed, clean_html, MAX_BYTES, new_safe_session

router = APIRouter()

# set by main.py
API_TOKEN = ""


def _dep(name, default):
    try:
        import main as _main
        v = getattr(_main, name, None)
        if v is not None:
            return v
    except Exception:
        pass
    return default


def _same_url_origin(first, second):
    def origin(url):
        try:
            parts = urlsplit(url)
            scheme = parts.scheme.lower()
            hostname = parts.hostname
            port = parts.port
        except ValueError:
            return None
        if (scheme not in ("http", "https") or not hostname
                or parts.username is not None or parts.password is not None):
            return None
        return (scheme, hostname.lower(),
                port if port is not None else (443 if scheme == "https" else 80))

    first_origin = origin(first)
    return first_origin is not None and first_origin == origin(second)


@router.api_route("/api/clean", methods=["GET", "POST"])
async def clean_proxy(url: str, request: Request, ephemeral: int = 0):
    """Fetch an external page, strip ads/trackers/scripts, return clean HTML.

    Separate cookie session per host: logins stay in backend/.cookies/ and
    never mix between sites. Login POSTs pass through (passwords are never
    stored - only Set-Cookie responses land in the jar). Every hop (including
    redirects) passes the SSRF gate. Non-HTML answers 415 so the viewer can
    fall back to a direct link instead of framing a download.

    ?ephemeral=1 to tryb ulotny: słoik żyje tylko w RAM (30 min bezczynności
    albo restart/wyczyszczenie), dysk nietknięty. Do logowania "na raz".
    """
    post_body = await request.body() if request.method == "POST" else None
    return await asyncio.to_thread(
        _clean_sync, url, request.method,
        {"content-type": request.headers.get("content-type", "")},
        dict(request.query_params), post_body, bool(int(ephemeral or 0)))


def _clean_sync(url, method, headers, query_params, post_body, ephemeral=False):
    from fastapi.responses import JSONResponse
    from sessions import persist_from_requests, session_state, attach_to_requests

    target = url
    body, fwd_ctype = None, None
    if method == "POST":
        if post_body is None or len(post_body) > MAX_BYTES:
            return JSONResponse({"error": "form too large"}, status_code=413)
        ctype = headers.get("content-type", "")
        if not ctype.startswith(("application/x-www-form-urlencoded",
                                 "multipart/form-data", "text/plain")):
            return JSONResponse({"error": "form type not proxied"}, status_code=415)
        body, fwd_ctype = post_body, ctype
    else:
        # GET forms (search boxes) arrive with extra query params - merge
        # them into the target instead of dropping the user's input.
        # "url", auth token and "ephemeral" are ours, never the target's.
        extra = [(k, v) for k, v in query_params.items()
                 if k not in ("url", "token", "ephemeral")]
        if extra:
            from urllib.parse import urlencode
            sep = "&" if "?" in target else "?"
            target = target + sep + urlencode(extra)

    try:
        host = urlparse(target).hostname or ""
    except (TypeError, ValueError):
        return JSONResponse({"error": "invalid URL"}, status_code=400)
    if method == "POST" and urlparse(target).scheme != "https":
        return JSONResponse(
            {"error": "login forms require an HTTPS destination"},
            status_code=403,
        )
    from settings_store import read_settings, effective_proxies
    settings = read_settings()
    if settings.get("settings_locked"):
        return JSONResponse(
            {"error": "settings unavailable; unlock the vault before proxying"},
            status_code=423,
        )
    if not settings.get("proxy_clean", True):
        return JSONResponse({"error": "cleaner disabled in settings"}, status_code=403)
    proxies = effective_proxies(settings)
    sess = _dep('new_safe_session', new_safe_session)(proxies)
    sess.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) MatrixHunt-Viewer/2.0",
        "Accept": "text/html,application/xhtml+xml",
    })
    # DNS is resolved by the proxy/exit in proxy mode; direct connections are
    # pinned by the safe adapter after the same public-address validation.
    check_dns = not bool(proxies)
    if ephemeral:
        from sessions import attach_ephemeral as _attach_eph
        _attach_eph(host, sess)
    else:
        attach_to_requests(host, sess)

    current, cur_method, cur_body = target, method, body
    try:
        for _ in range(4):
            ok, reason = _dep('is_url_allowed', is_url_allowed)(current, check_dns=check_dns)
            if not ok:
                return JSONResponse({"error": f"blocked: {reason}"}, status_code=403)
            if cur_method == "POST" and urlparse(current).scheme != "https":
                return JSONResponse(
                    {"error": "login forms require an HTTPS destination"},
                    status_code=403,
                )
            req_headers = {}
            if cur_body is not None and fwd_ctype:
                req_headers["Content-Type"] = fwd_ctype
            try:
                r = sess.request(cur_method, current, data=cur_body,
                                 headers=req_headers, timeout=15,
                                 allow_redirects=False, stream=True)
            except Exception:
                return JSONResponse({"error": "fetch failed"}, status_code=502)
            if r.status_code in (301, 302, 303, 307, 308):
                location = r.headers.get("Location", "")
                r.close()
                if not location:
                    return JSONResponse({"error": "empty redirect"}, status_code=502)
                redirect_target = urljoin(current, location)
                if (r.status_code in (307, 308) and cur_method == "POST"
                        and not _same_url_origin(current, redirect_target)):
                    return JSONResponse(
                        {"error": "login form redirect changed origin"},
                        status_code=403,
                    )
                current = redirect_target
                if r.status_code in (301, 302, 303) and cur_method == "POST":
                    cur_method, cur_body = "GET", None
                continue
            if r.status_code != 200:
                # 403/429 from the target means the store blocked the fetch,
                # not that something broke here. Epic Games in particular
                # refuses datacenter requests outright. The viewer shows this
                # message, so it must name the real cause or the user goes
                # looking for a bug that does not exist.
                why = {
                    401: "the store requires a login for this page",
                    403: "the store blocked the request (bot/datacenter filter)",
                    404: "page not found at the store",
                    429: "rate limited by the store, try again later",
                    451: "blocked for legal reasons at the store",
                }.get(r.status_code, "the store returned an error")
                r.close()
                return JSONResponse(
                    {"error": f"upstream {r.status_code}", "reason": why,
                     "url": current},
                    status_code=502)
            ctype = r.headers.get("Content-Type", "")
            if "html" not in ctype.lower():
                r.close()
                return JSONResponse(
                    {"error": "not HTML", "content_type": ctype, "url": current},
                    status_code=415,
                )
            # Bounded read: never buffer an unbounded upstream body. Without
            # stream=True a remote page (or a CSRF-triggered GET /api/clean
            # aimed at an attacker URL) could stream gigabytes into RAM before
            # the old post-hoc len(r.content) check ever ran.
            chunks, total, too_big = [], 0, False
            for chunk in r.iter_content(65536):
                if not chunk:
                    continue
                total += len(chunk)
                if total > MAX_BYTES:
                    too_big = True
                    break
                chunks.append(chunk)
            encoding = r.encoding or "utf-8"
            r.close()
            if too_big:
                return JSONResponse({"error": "page too large"}, status_code=413)
            html_text = b"".join(chunks).decode(encoding, "replace")
            # Persist against the host we actually ended on. Using the host
            # from the ORIGINAL url merged every cookie a redirect target set
            # into the first host's jar, which broke the per-site isolation
            # the viewer promises, and "forget this site" then logged the
            # other site out too.
            final_host = urlparse(current).hostname or host
            if ephemeral:
                from sessions import persist_ephemeral as _persist_eph
                from sessions import ephemeral_state as _eph_state
                _persist_eph(final_host, sess)
                state = _eph_state(final_host)
            else:
                persist_from_requests(final_host, sess)
                state = session_state(final_host)
            from filterlists import get_engine, custom_engine, elog
            if settings.get("filters_enabled", True):
                flt = {"engine": get_engine(),
                       "custom": custom_engine(settings),
                       "enabled": frozenset(lid for lid, on in
                                            settings.get("filter_lists", {}).items() if on),
                       "log": True}
                # Page-level $network rules (badware list): refuse known-filthy
                # pages outright with 451 instead of framing them.
                blocked, rule = flt["engine"].check(current, current, "document",
                                                    enabled=flt["enabled"])
                if blocked and getattr(rule, "network", False):
                    elog.add(current, current, rule, "blocked-page")
                    return JSONResponse(
                        {"error": "page blocked by filter list",
                         "rule": rule.raw[:160], "list": rule.list_id},
                        status_code=451)
            else:
                flt = None
            cleaned, removed, filtered = clean_html(
                html_text, current, flt=flt, token=API_TOKEN)
            return HTMLResponse(
                content=cleaned,
                headers={"X-MH-Cleaned": str(removed), "X-MH-Source": current,
                         "X-MH-Filtered": str(filtered),
                         "X-MH-Host": final_host,
                         "X-MH-Session": "active" if state["has_session"] else "none",
                         "X-MH-Ephemeral": "1" if ephemeral else "0",
                         "Content-Security-Policy": (
                             "default-src 'none'; img-src 'self'; "
                             "form-action 'self'; base-uri 'none'; "
                             "object-src 'none'; frame-src 'none'; "
                             "script-src 'none'; style-src 'none'"
                         )},
            )
        return JSONResponse({"error": "too many redirects"}, status_code=502)
    finally:
        sess.close()


IMG_MAX = 5 * 1024 * 1024
IMG_MAGIC = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"GIF87a": "image/gif",
    b"GIF89a": "image/gif",
    b"RIFF": "image/webp",  # + b"WEBP" at offset 8, checked below
    b"\x00\x00\x01\x00": "image/x-icon",
    b"BM": "image/bmp",
}


_HTML_MARKERS = (b"<script", b"<html", b"<iframe", b"<svg", b"<body",
                 b"<?php", b"<object", b"<embed")


def validate_image(blob, ctype):
    """Magic-byte sniff. Returns media type or None. Kills polyglots:
    HTML/JS served as .jpg must never reach the browser as an image
    (mime-sniffing XSS) - hence strict magic + nosniff on serve.

    Magic bytes alone are not enough: a valid PNG header followed by
    <script> passed the header check, so a valid image carrying an HTML
    payload is rejected too. No legitimate thumbnail contains these
    markers, and nosniff stays as the second layer.
    """
    if not blob or len(blob) > IMG_MAX:
        return None
    low = blob[:4096].lower() + blob[-4096:].lower() if len(blob) > 8192 else blob.lower()
    if any(m in low for m in _HTML_MARKERS):
        return None
    for magic, mime in IMG_MAGIC.items():
        if blob.startswith(magic):
            if magic == b"RIFF" and blob[8:12] != b"WEBP":
                return None
            if "image/" not in (ctype or "").lower() and ctype:
                return None
            return mime
    return None


@router.get("/api/img")
async def img_proxy(url: str):
    """Image-only proxy for offer thumbnails. The browser never touches
    third-party image hosts directly: no referrer leak, no malicious
    payload reaches Chrome's codecs unless it is byte-valid image data."""
    return await asyncio.to_thread(_img_sync, url)


def _img_sync(url):
    session = _dep('new_safe_session', new_safe_session)()
    try:
        return _img_sync_with_session(url, session)
    finally:
        session.close()


def _img_sync_with_session(url, session):
    from fastapi.responses import JSONResponse, Response
    from urllib.parse import urljoin
    # Re-validate every hop: requests follows redirects by default, so a
    # public URL could 302 to 127.0.0.1 or 169.254.169.254 and the single
    # upfront check would never see it. Same guard as _clean_sync.
    target, r = url, None
    for _hop in range(6):
        ok, reason = _dep('is_url_allowed', is_url_allowed)(target)
        if not ok:
            if r is not None:
                r.close()
            return JSONResponse({"error": f"blocked: {reason}"}, status_code=403)
        try:
            r = session.get(target, timeout=15, stream=True, allow_redirects=False, headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) MatrixHunt-Viewer/2.0",
                "Accept": "image/*",
            })
        except Exception:
            if r is not None:
                r.close()
            return JSONResponse({"error": "fetch failed"}, status_code=502)
        if r.status_code in (301, 302, 303, 307, 308):
            loc = r.headers.get("Location", "")
            r.close()
            if not loc:
                return JSONResponse({"error": "redirect without Location"}, status_code=502)
            target = urljoin(target, loc)
            continue
        break
    else:
        if r is not None:
            r.close()
        return JSONResponse({"error": "too many redirects"}, status_code=502)
    try:
        if r.status_code != 200:
            return JSONResponse({"error": f"upstream {r.status_code}"}, status_code=502)
        chunks, size = [], 0
        for chunk in r.iter_content(65536):
            size += len(chunk)
            if size > IMG_MAX:
                return JSONResponse({"error": "image too large"}, status_code=413)
            chunks.append(chunk)
        blob = b"".join(chunks)
    finally:
        r.close()
    mime = validate_image(blob, r.headers.get("Content-Type", ""))
    if not mime:
        return JSONResponse({"error": "not a valid image"}, status_code=415)
    return Response(content=blob, media_type=mime, headers={
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400",
    })
