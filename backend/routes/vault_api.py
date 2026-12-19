from fastapi import APIRouter, HTTPException, Request

try:
    from config import BASE_DIR
except Exception:
    from backend.config import BASE_DIR

router = APIRouter()


@router.get("/api/vault/status")
async def vault_status():
    """Locked? Which sensitive files exist and are they sealed?"""
    import os
    from vault import vault, jar_fingerprint
    from sessions import JAR_DIR
    files = []
    for p in [BASE_DIR / ".session_secret", BASE_DIR / ".app_settings.json"]:
        if p.exists():
            raw = p.read_bytes()
            files.append({"file": p.name,
                          "sealed": raw.startswith(b"VAULT1:"),
                          "fp": jar_fingerprint(p)})
    if JAR_DIR.exists():
        for f in sorted(JAR_DIR.glob("*.json")):
            raw = f.read_bytes()
            files.append({"file": f"cookies/{f.name}",
                          "sealed": raw.startswith(b"VAULT1:"),
                          "fp": jar_fingerprint(f)})
    return {"locked": vault.locked,
            "env_key": bool(os.environ.get("MH_VAULT_PASSWORD")),
            "files": files}


@router.post("/api/vault/unlock")
async def vault_unlock(request: Request):
    from fastapi.responses import JSONResponse
    from vault import vault
    try:
        password = (await request.json()).get("password", "")
    except Exception:
        raise HTTPException(status_code=400, detail="JSON {password} required")
    try:
        if vault.unlock(password):
            return {"locked": False}
    except OSError as exc:
        print(f"[vault] plaintext sealing failed: {exc}")
        return JSONResponse(
            {"error": "could not securely seal existing sensitive files"},
            status_code=500,
        )
    return JSONResponse({"error": "wrong password"}, status_code=403)


@router.post("/api/vault/lock")
async def vault_lock():
    from vault import vault
    vault.lock()
    return {"locked": True}
