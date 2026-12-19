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
    from routes.proxy_api import router as proxy_router
    from routes.auth_api import router as auth_router
except Exception:
    from backend.routes.pages import router as pages_router
    from backend.routes.db_api import router as db_router
    from backend.routes.settings_api import router as settings_router
    from backend.routes.vault_api import router as vault_router
    from backend.routes.diagnostics_api import router as diagnostics_router
    from backend.routes.sessions_api import router as sessions_router
    from backend.routes.offers_api import router as offers_router
    from backend.routes.proxy_api import router as proxy_router
    from backend.routes.auth_api import router as auth_router
app.include_router(pages_router)
app.include_router(db_router)
app.include_router(settings_router)
app.include_router(vault_router)
app.include_router(diagnostics_router)
app.include_router(sessions_router)
app.include_router(offers_router)
app.include_router(proxy_router)
app.include_router(auth_router)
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


# wire router deps
try:
    from routes import offers_api as _offers_api
    from routes import proxy_api as _proxy_api
except Exception:
    from backend.routes import offers_api as _offers_api
    from backend.routes import proxy_api as _proxy_api
_offers_api.SessionFactory = SessionFactory
_offers_api.guarded_scrape = guarded_scrape
_proxy_api.API_TOKEN = API_TOKEN
# compat aliases for tests/imports
scrapers_status = _offers_api.scrapers_status
get_offers = _offers_api.get_offers
price_changes = _offers_api.price_changes
get_stats = _offers_api.get_stats
trigger_scrape = _offers_api.trigger_scrape
get_favorites = _offers_api.get_favorites
rss_feed = _offers_api.rss_feed
# proxy compat
_same_url_origin = _proxy_api._same_url_origin
_clean_sync = _proxy_api._clean_sync
validate_image = _proxy_api.validate_image
img_proxy = _proxy_api.img_proxy
_clean_proxy = _proxy_api.clean_proxy
try:
    from cleaner import is_url_allowed, new_safe_session
except Exception:
    from backend.cleaner import is_url_allowed, new_safe_session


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
