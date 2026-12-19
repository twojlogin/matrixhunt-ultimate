import os
from pathlib import Path

BASE_DIR = Path(__file__).parent
FRONTEND_DIR = BASE_DIR.parent / "frontend"
TOOLS_DIR = BASE_DIR.parent / "tools"
DATA_DIR = BASE_DIR.parent / "data"

# Tryb publiczny (MH_PUBLIC=1): aplikacja tylko do odczytu — blokuje zapisy,
# scrapowanie i zmiany stanu. Przydatne przy wystawianiu przez Cloudflare
# Tunnel, żeby nie udostępniać jednoosobowej aplikacji całemu internetowi.
MH_PUBLIC = os.environ.get("MH_PUBLIC", "").strip() in ("1", "true", "yes")

# /data is NOT a blanket static mount. It held data/vulncheck.json, which
# pins the exact version of every installed dependency, and that file was
# served to anyone who asked for /data/vulncheck.json with no token. Only the
# four public catalogues are exposed, by explicit name.
PUBLIC_DATA_PATHS = {
    "seed_offers.json": DATA_DIR / "seed_offers.json",
    "retro.json": DATA_DIR / "retro.json",
    "bookmarks.json": DATA_DIR / "bookmarks.json",
}

DB_PATH = f"sqlite:///{BASE_DIR / 'matrixhunt.db'}"
