import asyncio

from fastapi import APIRouter, HTTPException, Request

router = APIRouter()


@router.get("/api/settings")
async def settings_get():
    """Public runtime settings + live Tor reachability. No secrets."""
    from settings_store import read_settings, tor_available
    data = read_settings()
    data["tor_reachable"] = tor_available()
    return data


@router.post("/api/settings")
async def settings_set(request: Request):
    from fastapi.responses import JSONResponse
    from settings_store import write_setting
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="JSON body required")
    key, value = payload.get("key"), payload.get("value")
    try:
        return write_setting(key, value)
    except PermissionError:
        return JSONResponse({"error": "vault locked or settings unavailable"},
                            status_code=423)
    except ValueError:
        return JSONResponse({"error": "invalid setting"}, status_code=400)


@router.get("/api/netcheck")
async def netcheck():
    """Proof the proxy/Tor path is real: your direct IP vs the egress IP.

    Fetches an IP-echo API twice - once direct, once through the configured
    route (Tor/upstream/direct) - so the UI can show "YOU x.x.x.x -> EXIT
    y.y.y.y (via Tor)". No sciema: if both match and Tor was requested,
    Tor is NOT working and the UI says so.
    """
    return await asyncio.to_thread(_netcheck_sync)


def _netcheck_sync():
    import requests as _requests
    from settings_store import read_settings, effective_proxies

    def fetch(proxies):
        try:
            r = _requests.get("https://check.torproject.org/api/ip", timeout=12,
                              proxies=proxies or None)
            d = r.json() if r.ok else {}
            return {"ip": d.get("IP"), "is_tor": bool(d.get("IsTor")), "ok": True}
        except Exception as e:
            return {"ip": None, "is_tor": False, "ok": False,
                    "error": str(e)[:100]}

    settings = read_settings()
    direct = fetch(None)
    egress = fetch(effective_proxies(settings))
    via = "tor" if settings.get("tor") else (
        "upstream" if settings.get("upstream_proxy") else "direct")
    routed = egress.get("ok") and egress.get("ip") != direct.get("ip")
    tor_claim_ok = (not settings.get("tor")) or bool(egress.get("is_tor"))
    return {"direct": direct, "egress": egress, "via": via,
            "proxies_configured": effective_proxies(settings),
            "routed": routed, "tor_claim_ok": tor_claim_ok}
