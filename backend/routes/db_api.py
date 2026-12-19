import re

from fastapi import APIRouter, HTTPException

try:
    from config import BASE_DIR
except Exception:
    from backend.config import BASE_DIR

router = APIRouter()


def _db_ro():
    """Read-only connection to the app DB. No writes, ever."""
    import sqlite3
    return sqlite3.connect(f"file:{BASE_DIR / 'matrixhunt.db'}?mode=ro", uri=True)


def _db_tables():
    con = _db_ro()
    try:
        return [r[0] for r in con.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    finally:
        con.close()


def _qident(name: str) -> str:
    """Quote an SQL identifier safely (double-quote, escape inner quotes).
    Only called after table name has been allowlisted + regex-validated."""
    return '"' + name.replace('"', '""') + '"'


@router.get("/api/db/tables")
async def db_tables():
    con = _db_ro()
    try:
        out = []
        for t in _db_tables():
            n = con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
            cols = [r[1] for r in con.execute(f'PRAGMA table_info("{t}")')]
            out.append({"table": t, "rows": n, "columns": cols})
        return out
    finally:
        con.close()


@router.get("/api/db/rows")
async def db_rows(table: str, search: str = "", page: int = 1, limit: int = 100):
    # Table names can never be bound parameters - allowlist against the
    # schema instead (the desktop original interpolated them raw).
    # Re-derive table from the schema so user-controlled input never
    # reaches the SQL string - only validated names from the database do.
    _valid_tables = set(_db_tables())
    if table not in _valid_tables:
        raise HTTPException(status_code=400, detail="unknown table")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table):
        raise HTTPException(status_code=400, detail="unknown table")
    limit = max(1, min(limit, 200))
    page = max(1, page)
    con = _db_ro()
    try:
        cols = [r[1] for r in con.execute(f'PRAGMA table_info({_qident(table)})')]
        where, params = "", []
        if search:
            text_cols = [c for c in cols]
            where = "WHERE " + " OR ".join(f'CAST("{c}" AS TEXT) LIKE ?' for c in text_cols)
            params = [f"%{search}%"] * len(text_cols)
        total = con.execute(f'SELECT COUNT(*) FROM {_qident(table)} {where}', params).fetchone()[0]
        rows = con.execute(
            f'SELECT * FROM {_qident(table)} {where} LIMIT ? OFFSET ?',
            params + [limit, (page - 1) * limit]).fetchall()
        return {"table": table, "columns": cols, "total": total,
                "page": page, "limit": limit,
                "rows": [list(r) for r in rows]}
    finally:
        con.close()
