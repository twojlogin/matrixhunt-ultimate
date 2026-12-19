from fastapi import APIRouter
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

try:
    from config import FRONTEND_DIR, TOOLS_DIR, PUBLIC_DATA_PATHS
except Exception:
    from backend.config import FRONTEND_DIR, TOOLS_DIR, PUBLIC_DATA_PATHS

router = APIRouter()


@router.get("/data/{name}")
async def data_file(name: str):
    path = PUBLIC_DATA_PATHS.get(name)
    if path is None:
        return JSONResponse({"error": "not found"}, status_code=404)
    if not path.exists():
        return JSONResponse({"error": "not found"}, status_code=404)
    return FileResponse(str(path), media_type="application/json")


@router.get("/", response_class=HTMLResponse)
async def root():
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@router.get("/offers", response_class=HTMLResponse)
async def offers_page():
    # Osobna trasa, bo strona glowna (sprzet + statystyki) jest zwyklym HTML-em
    # bez Reacta, a lista ofert to komponent. Trzymanie ich razem zmuszalo
    # kazde wejscie do sciagania i kompilowania calego JSX.
    return FileResponse(str(FRONTEND_DIR / "offers.html"))


@router.get("/uwagi", response_class=HTMLResponse)
async def uwagi_page():
    return FileResponse(str(TOOLS_DIR / "pages" / "uwagi.html"))


@router.get("/pad")
async def pad_test():
    return FileResponse(str(FRONTEND_DIR / "pad_test.html"))


@router.get("/retro")
async def retro_hub():
    return FileResponse(str(TOOLS_DIR / "pages" / "retro.html"))


@router.get("/wiki")
async def wiki_hub():
    return FileResponse(str(TOOLS_DIR / "pages" / "wiki.html"))


@router.get("/bookmarks")
async def bookmarks_hub():
    return FileResponse(str(TOOLS_DIR / "pages" / "bookmarks.html"))


@router.get("/flash")
async def flash_player():
    return FileResponse(str(TOOLS_DIR / "pages" / "flash_player.html"))


@router.get("/muzeum")
async def muzeum():
    """Muzeum okazów: lokalna kolekcja ataków złapanych przez sanityzer."""
    return FileResponse(str(TOOLS_DIR / "pages" / "muzeum.html"))


@router.get("/sprzet")
async def sprzet():
    return FileResponse(str(TOOLS_DIR / "pages" / "sprzet.html"))


@router.get("/view")
async def viewer():
    return FileResponse(str(TOOLS_DIR / "pages" / "viewer.html"))


@router.get("/db")
async def db_viewer():
    return FileResponse(str(TOOLS_DIR / "pages" / "db.html"))


@router.get("/sw.js")
async def service_worker():
    # Served from the root so the worker gets "/" scope rather than "/static/".
    return FileResponse(
        str(FRONTEND_DIR / "sw.js"),
        media_type="application/javascript",
        headers={"Cache-Control": "no-cache", "Service-Worker-Allowed": "/"},
    )


@router.get("/manifest.json")
async def web_manifest():
    return FileResponse(str(FRONTEND_DIR / "manifest.json"), media_type="application/manifest+json")
