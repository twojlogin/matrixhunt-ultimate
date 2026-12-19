import asyncio
import re
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from xml.sax.saxutils import escape
from urllib.parse import urljoin, urlparse, urlsplit

from cleaner import is_url_allowed, clean_html, MAX_BYTES, new_safe_session
from steam_auth import build_login_url, verify_response, fetch_persona, fetch_games_count

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from database import init_db, Offer, PriceHistory

try:
    from config import BASE_DIR, FRONTEND_DIR, TOOLS_DIR, DATA_DIR, MH_PUBLIC, PUBLIC_DATA_PATHS, DB_PATH
    from runtime import find_port, lock_cors_to_port
    from services.offers_service import (
        _is_unsafe_file_url,
        _safe_offer_url,
        _canonical_url,
        _norm_title,
        _merge_twins,
        _apply_price,
        save_deals_to_db as _save_deals_to_db,
        load_seed_catalog as _load_seed_catalog,
    )
    from services.scraping_service import (
        SCRAPER_CLASSES,
        DISABLED_SCRAPERS,
        PARKED_REASON,
        run_all_scrapers,
        guarded_scrape as _guarded_scrape,
    )
except Exception:
    from backend.config import BASE_DIR, FRONTEND_DIR, TOOLS_DIR, DATA_DIR, MH_PUBLIC, PUBLIC_DATA_PATHS, DB_PATH
    from backend.runtime import find_port, lock_cors_to_port
    from backend.services.offers_service import (
        _is_unsafe_file_url,
        _safe_offer_url,
        _canonical_url,
        _norm_title,
        _merge_twins,
        _apply_price,
        save_deals_to_db as _save_deals_to_db,
        load_seed_catalog as _load_seed_catalog,
    )
    from backend.services.scraping_service import (
        SCRAPER_CLASSES,
        DISABLED_SCRAPERS,
        PARKED_REASON,
        run_all_scrapers,
        guarded_scrape as _guarded_scrape,
    )

app = FastAPI(title="MatrixHunt Ultimate", version="1.0.0")
# The dashboard is served same-origin, so no cross-origin access is needed at
# all. CORSMiddleware is therefore configured to emit nothing, and _api_guard
# echoes the origin back only when it is EXACTLY this app's own origin.
# An "any loopback port" regex used to sit here, which let a page served by
# any other local app read /api/client-config and drive every state-changing
# endpoint - a local-origin hijack. Pinning it from a startup hook did not
# work either: Starlette builds the middleware stack before startup events
# run, so mutating the kwargs there was a silent no-op.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_origin_regex="",
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-MH-Token"],
)

# Tryb publiczny (MH_PUBLIC=1): aplikacja tylko do odczytu — blokuje zapisy,
# scrapowanie i zmiany stanu. Przydatne przy wystawianiu przez Cloudflare
# Tunnel, żeby nie udostępniać jednoosobowej aplikacji całemu internetowi.
_MH_PUBLIC = MH_PUBLIC

if _MH_PUBLIC:
    print("[MH_PUBLIC] tryb tylko-do-odczytu: zapisy i scrapowanie zablokowane")
app.mount("/tools", StaticFiles(directory=str(TOOLS_DIR)), name="tools")
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="frontend-static")

try:
    from routes.pages import router as pages_router
    from routes.db_api import router as db_router
    from routes.settings_api import router as settings_router
    from routes.vault_api import router as vault_router
    from routes.diagnostics_api import router as diagnostics_router
    from routes.sessions_api import router as sessions_router
    from routes.offers_api import router as offers_router
except Exception:
    from backend.routes.pages import router as pages_router
    from backend.routes.db_api import router as db_router
    from backend.routes.settings_api import router as settings_router
    from backend.routes.vault_api import router as vault_router
    from backend.routes.diagnostics_api import router as diagnostics_router
    from backend.routes.sessions_api import router as sessions_router
    from backend.routes.offers_api import router as offers_router
app.include_router(pages_router)
app.include_router(db_router)
app.include_router(settings_router)
app.include_router(vault_router)
app.include_router(diagnostics_router)
app.include_router(sessions_router)
app.include_router(offers_router)
# /data is NOT a blanket static mount. Only selected catalogues are exposed.
_PUBLIC_DATA = tuple(PUBLIC_DATA_PATHS.keys())
_DATA_PATHS = PUBLIC_DATA_PATHS



try:
    from security import (
        session_secret as _session_secret,
        make_api_token,
        is_loopback_host as _is_loopback_host,
        is_loopback_client as _is_loopback_client,
        token_ok as _token_ok,
        is_own_origin as _is_own_origin,
        create_api_guard,
    )
except Exception:
    from backend.security import (
        session_secret as _session_secret,
        make_api_token,
        is_loopback_host as _is_loopback_host,
        is_loopback_client as _is_loopback_client,
        token_ok as _token_ok,
        is_own_origin as _is_own_origin,
        create_api_guard,
    )


def _session_secret_wrapper():
    return _session_secret(BASE_DIR)


from starlette.middleware.sessions import SessionMiddleware
app.add_middleware(SessionMiddleware, secret_key=_session_secret_wrapper(),
                   session_cookie="mh_session", max_age=30 * 24 * 3600,
                   same_site="lax", https_only=_MH_PUBLIC)


def _api_token():
    return make_api_token()


API_TOKEN = _api_token()

_api_guard = create_api_guard(
    get_api_token=lambda: API_TOKEN,
    get_mh_public=lambda: _MH_PUBLIC,
)
app.middleware("http")(_api_guard)

@app.get("/api/client-config")
async def client_config():
    """Token + port for the same-origin UI, guarded by peer and origin checks."""
    return {"token": API_TOKEN, "port": getattr(app.state, "port", 8765)}

# DB_PATH imported from config
SessionFactory = init_db(DB_PATH)

def save_deals_to_db(deals, refresh_sources=()):
    return _save_deals_to_db(
        deals, refresh_sources=refresh_sources,
        session_factory=SessionFactory, Offer=Offer, PriceHistory=PriceHistory,
    )


async def guarded_scrape():
    return await _guarded_scrape(save_deals_to_db)


def load_seed_catalog():
    """Insert the curated permanent-free catalog when the DB is near-empty.

    Only 1-2 scrapers return live deals on a good day, so a fresh install
    would otherwise show a near-empty page. Seeds are verified (Steam API
    is_free / live page check at build time) and idempotent via URL dedupe.
    Normal operation (DB >= 20 rows) is untouched.
    """
    return _load_seed_catalog(
        data_dir=DATA_DIR, session_factory=SessionFactory,
        Offer=Offer, PriceHistory=PriceHistory,
    )







MAX_OFFERS_LIMIT = 1000


@app.api_route("/api/clean", methods=["GET", "POST"])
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
    import asyncio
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
    sess = new_safe_session(proxies)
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
            ok, reason = is_url_allowed(current, check_dns=check_dns)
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





@app.get("/api/img")
async def img_proxy(url: str):
    """Image-only proxy for offer thumbnails. The browser never touches
    third-party image hosts directly: no referrer leak, no malicious
    payload reaches Chrome's codecs unless it is byte-valid image data."""
    import asyncio
    return await asyncio.to_thread(_img_sync, url)


def _img_sync(url):
    session = new_safe_session()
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
        ok, reason = is_url_allowed(target)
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


@app.get("/api/auth/steam/login")
async def steam_login(request: Request):
    from fastapi.responses import RedirectResponse, JSONResponse
    base = _auth_base(request)
    if not base:
        return JSONResponse({"error": "unexpected host"}, status_code=400)
    url = build_login_url(realm=base + "/", return_to=base + "/api/auth/steam/return")
    return RedirectResponse(url)


@app.get("/api/auth/steam/return")
async def steam_return(request: Request):
    import asyncio
    from fastapi.responses import RedirectResponse, JSONResponse
    base = _auth_base(request)
    if not base:
        return JSONResponse({"error": "unexpected host"}, status_code=400)
    # verify_response does a blocking POST with timeout=15. In an async def
    # that stalls the whole event loop, so every other endpoint froze for the
    # duration of a login attempt.
    steamid = await asyncio.to_thread(
        verify_response, dict(request.query_params), base.split("://")[1])
    if not steamid:
        return JSONResponse({"error": "Steam did not confirm this login"}, status_code=403)
    request.session.clear()
    request.session["steamid"] = steamid
    return RedirectResponse("/?steam=1")


@app.get("/api/auth/steam/me")
async def steam_me(request: Request):
    import asyncio
    import time
    steamid = request.session.get("steamid")
    if not steamid:
        return {"logged_in": False}
    cached = request.session.get("persona")
    games = request.session.get("games_count")
    # Time-based only. "not cached" fired on every request for an account
    # with no persona name, so each /me re-ran up to 35s of blocking I/O.
    if time.time() - request.session.get("games_at", 0) > 3600:
        persona, gameinfo = await asyncio.gather(
            asyncio.to_thread(fetch_persona, steamid),
            asyncio.to_thread(fetch_games_count, steamid),
        )
        cached = persona or cached or steamid
        # fetch_games_count returns a (count, private) tuple; guard it, a
        # future refactor returning a bare int would raise here.
        if isinstance(gameinfo, tuple) and len(gameinfo) == 2:
            games, private = gameinfo
        else:
            games, private = (gameinfo if gameinfo is not None else games), \
                request.session.get("games_private", True)
        request.session["persona"] = cached
        request.session["games_count"] = games
        request.session["games_private"] = private
        request.session["games_at"] = time.time()
    return {"logged_in": True, "steamid": steamid, "persona": cached,
            "games_count": games, "games_private": request.session.get("games_private", True)}


@app.post("/api/auth/steam/logout")
async def steam_logout(request: Request):
    request.session.clear()
    return {"logged_in": False}


# wire router deps
try:
    from routes import offers_api as _offers_api
except Exception:
    from backend.routes import offers_api as _offers_api
_offers_api.SessionFactory = SessionFactory
_offers_api.guarded_scrape = guarded_scrape
# compat aliases for tests/imports
scrapers_status = _offers_api.scrapers_status
get_offers = _offers_api.get_offers
price_changes = _offers_api.price_changes
get_stats = _offers_api.get_stats
trigger_scrape = _offers_api.trigger_scrape
get_favorites = _offers_api.get_favorites
rss_feed = _offers_api.rss_feed


@asynccontextmanager
async def lifespan(app):
    from vault import vault, seal_plaintext_leftovers
    if not vault.locked:
        seal_plaintext_leftovers(vault)
    # CORS must be pinned to the port we actually listen on, and it has to
    # happen for EVERY launch method. It used to run only under
    # `python main.py`, so `uvicorn main:app` - the documented FastAPI way -
    # kept the permissive "any loopback port" regex and steam_login returned
    # 400 "unexpected host" on any other port. Resolve the real port from the
    # server socket, and fall back to the 8000 default when it is not
    # bound yet (e.g. tests importing the app).
    port = getattr(app.state, "port", None)
    if not port:
        srv = getattr(app, "server", None)
        sockets = getattr(srv, "sockets", None) if srv is not None else None
        if sockets:
            try:
                port = sockets[0].getsockname()[1]
            except (OSError, IndexError, TypeError):
                port = None
    if port:
        app.state.port = port
        _lock_cors_to_port(port)
    # try/finally on the first session too: an exception between here and the
    # close() leaked the connection, unlike the second block which had one.
    session = SessionFactory()
    try:
        count = session.query(Offer).count()
    finally:
        session.close()
    if count == 0:
        print("Empty DB, running initial scrape...")
        deals, refreshed_sources = await run_all_scrapers()
        try:
            save_deals_to_db(deals, refresh_sources=refreshed_sources)
        except Exception as e:
            print(f"Initial scrape write failed: {e}")
    else:
        print(f"DB has {count} offers, skipping initial scrape.")
    session = SessionFactory()
    try:
        if session.query(Offer).count() < 20:
            try:
                n, _ = load_seed_catalog()
                print(f"Seed catalog: {n} permanent-free titles ensured.")
            except Exception as e:
                print(f"Seed catalog write failed: {e}")
    finally:
        session.close()
    bound = getattr(app.state, "port", None) or 8000
    print(f"MatrixHunt Ultimate ready on http://localhost:{bound}")
    yield


app.router.lifespan_context = lifespan


def _lock_cors_to_port(port):
    return lock_cors_to_port(app, port)


if __name__ == "__main__":
    import os as _os
    import uvicorn
    _host = _os.environ.get("MH_HOST", "127.0.0.1").strip() or "127.0.0.1"
    if not _MH_PUBLIC and not _is_loopback_host(_host):
        raise SystemExit("MH_HOST must be loopback unless MH_PUBLIC=1")
    port = find_port()
    app.state.port = port
    _lock_cors_to_port(port)
    print(f"MatrixHunt Ultimate ready on http://{_host}:{port}")
    uvicorn.run(app, host=_host, port=port)
