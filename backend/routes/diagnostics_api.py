import asyncio

from fastapi import APIRouter

router = APIRouter()


@router.get("/api/specimens")
async def specimens_list(limit: int = 200):
    """Okazy ataków (najnowsze pierwsze) + zestawienie. Tylko loopback."""
    import specimens
    return {"stats": specimens.stats(),
            "items": specimens.tail(limit=max(1, min(limit, 1000)))}


@router.get("/api/linkcheck")
async def linkcheck(url: str):
    """Werdykt dla adresu (link doctor). Nie pobiera treści strony. Loopback."""
    import linkdoctor
    return await asyncio.to_thread(linkdoctor.check_url, url)


@router.get("/api/filterlists")
async def filterlists_status():
    """Subscription lists: rule counts, last update, on/off state, custom lists."""
    from filterlists import get_engine, custom_engine, custom_file_id, LISTS
    from settings_store import read_settings
    eng = get_engine()
    settings = read_settings()
    enabled = settings.get("filter_lists", {})
    cent = custom_engine(settings)
    custom_n = len([l for l in (settings.get("custom_rules") or "").splitlines()
                    if l.strip() and not l.strip().startswith("!")])
    return {
        "filters_enabled": bool(settings.get("filters_enabled", True)),
        "lists": [
            {"id": lid, "name": meta["name"], "url": meta["url"],
             "enabled": bool(enabled.get(lid, True)),
             "rules": eng.stats.get(lid, {}).get("network", 0),
             "exceptions": eng.stats.get(lid, {}).get("exceptions", 0),
             "updated": eng.loaded.get(lid, {}).get("updated", 0),
             "error": eng.loaded.get(lid, {}).get("error")}
            for lid, meta in LISTS.items()],
        "custom_lists": [
            {"id": custom_file_id(lst["url"]), "name": lst.get("name", ""),
             "url": lst["url"], "enabled": bool(lst.get("enabled", True)),
             "rules": cent.stats.get(custom_file_id(lst["url"]), {}).get("network", 0),
             "updated": cent.loaded.get(custom_file_id(lst["url"]), {}).get("updated", 0)}
            for lst in settings.get("custom_lists", [])],
        "custom_rules": custom_n}


@router.post("/api/filterlists/refresh")
async def filterlists_refresh():
    """Force re-download of all subscription lists (built-in + custom)."""
    def _work():
        from filterlists import reset_engine, get_engine, download_custom_lists
        reset_engine()
        eng = get_engine()
        errors = {lid: v.get("error") for lid, v in eng.loaded.items()
                  if v.get("error")}
        errors.update(download_custom_lists())
        return {"lists": len(eng.loaded), "errors": errors}
    return await asyncio.to_thread(_work)


@router.get("/api/filterlog")
async def filterlog(host: str = "", limit: int = 100):
    """What got blocked, where, by which exact rule. Newest last."""
    from filterlists import elog
    return elog.tail(limit=max(1, min(limit, 500)), host=host or None)


@router.get("/api/vulncheck")
async def vulncheck_cached():
    """Last dependency audit (cached, zero traffic)."""
    from vulncheck import cached_audit
    return cached_audit()


@router.post("/api/vulncheck")
async def vulncheck_run():
    """Run the dependency audit now. Manual trigger only - OSV + KEV stay
    untouched until you click. May take ~30s (one OSV batch + KEV fetch)."""
    from fastapi.responses import JSONResponse
    from vulncheck import run_audit
    report = await asyncio.to_thread(run_audit)
    # A failed run is a failure, not a clean result. 200 with total:0 used to
    # tell the dashboard "0 vulnerabilities" when OSV was unreachable.
    if not report.get("ok", True):
        return JSONResponse(report, status_code=502)
    return report


@router.get("/api/cvefeed")
async def cvefeed(q: str = "", limit: int = 30):
    """Actively-exploited CVEs (CISA KEV) matching q. Empty q -> newest."""
    from vulncheck import kev_search
    return await asyncio.to_thread(kev_search, q, max(1, min(limit, 100)))
