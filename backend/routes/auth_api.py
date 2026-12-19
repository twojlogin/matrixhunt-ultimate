import asyncio
import time

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, RedirectResponse

try:
    from steam_auth import build_login_url, verify_response, fetch_persona, fetch_games_count
except Exception:
    from backend.steam_auth import build_login_url, verify_response, fetch_persona, fetch_games_count

router = APIRouter()


def _auth_base(request):
    """Scheme+host the browser used. Only loopback on OUR bound port."""
    host = (request.headers.get("host") or "").split(",")[0].strip()
    port = getattr(request.app.state, "port", 8000)
    if host not in (f"127.0.0.1:{port}", f"localhost:{port}"):
        return None
    return f"http://{host}"


@router.get("/api/auth/steam/login")
async def steam_login(request: Request):
    base = _auth_base(request)
    if not base:
        return JSONResponse({"error": "unexpected host"}, status_code=400)
    url = build_login_url(realm=base + "/", return_to=base + "/api/auth/steam/return")
    return RedirectResponse(url)


@router.get("/api/auth/steam/return")
async def steam_return(request: Request):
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


@router.get("/api/auth/steam/me")
async def steam_me(request: Request):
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


@router.post("/api/auth/steam/logout")
async def steam_logout(request: Request):
    request.session.clear()
    return {"logged_in": False}
