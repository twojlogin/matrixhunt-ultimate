import re

from fastapi import APIRouter, HTTPException

router = APIRouter()


@router.get("/api/sessions")
async def sessions_list():
    """Which external sites hold a cookie session. Counts only, no values."""
    from sessions import list_sessions
    return list_sessions()


@router.delete("/api/sessions/{host}")
async def sessions_forget(host: str):
    """Wipe one site's cookies = log that site out. Others untouched."""
    from sessions import forget_host
    if not re.fullmatch(r"[A-Za-z0-9.-]{1,100}", host):
        raise HTTPException(status_code=400, detail="bad host")
    return {"forgotten": forget_host(host.lower()), "host": host.lower()}


@router.delete("/api/sessions")
async def sessions_forget_all():
    from sessions import forget_all
    return {"forgotten_sites": forget_all()}


@router.get("/api/sessions-ephemeral")
async def sessions_ephemeral_list():
    """Sesje ulotne (RAM): co żyje w tej chwili. Liczniki, nie wartości."""
    from sessions import list_ephemeral
    return {"ephemeral": list_ephemeral()}


@router.delete("/api/sessions-ephemeral")
async def sessions_ephemeral_forget_all():
    """Wyczyść WSZYSTKIE sesje ulotne z RAM. Dysk i tak jest nietknięty."""
    from sessions import forget_ephemeral_all
    return {"forgotten_ephemeral": forget_ephemeral_all()}


@router.delete("/api/sessions-ephemeral/{host}")
async def sessions_ephemeral_forget(host: str):
    """Wyczyść ulotną sesję jednego hosta z RAM."""
    from sessions import forget_ephemeral
    if not re.fullmatch(r"[A-Za-z0-9.-]{1,100}", host):
        raise HTTPException(status_code=400, detail="bad host")
    return {"forgotten": forget_ephemeral(host.lower()), "host": host.lower()}
