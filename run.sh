#!/usr/bin/env bash
# Standardowy start MatrixHunt Ultimate.
# Tworzy .venv jeśli brak, instaluje zależności gdy potrzeba, uruchamia serwer.
# Użycie: ./run.sh [--clean] [-- argi_dla_aplikacji]
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

VENV="$ROOT/.venv"
PY="$VENV/bin/python"
PIP="$VENV/bin/pip"

CLEAN=0
UPGRADE=0
APP_ARGS=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    --clean)
      CLEAN=1
      shift
      ;;
    --upgrade)
      UPGRADE=1
      shift
      ;;
    -h|--help)
      echo "Użycie: ./run.sh [--clean] [--upgrade] [-- argi_dla_aplikacji]"
      echo "  --clean    usuwa stare .venv i stawia środowisko od nowa przed startem"
      echo "  --upgrade  aktualizuje zależności z requirements.txt (pip --upgrade) przed startem"
      exit 0
      ;;
    --)
      shift
      APP_ARGS+=("$@")
      break
      ;;
    *)
      APP_ARGS+=("$1")
      shift
      ;;
  esac
done

if [ "$CLEAN" -eq 1 ] && [ -d "$VENV" ]; then
  echo "[matrixhunt] --clean: usuwam stare .venv..."
  rm -rf "$VENV"
fi

if [ ! -x "$PY" ]; then
  echo "[matrixhunt] tworzę .venv..."
  python3 -m venv "$VENV"
fi

# Instaluj zależności tylko gdy requirements się zmieniły lub brak kluczowych pakietów.
REQ_HASH_FILE="$VENV/.requirements.sha256"
REQ_HASH="$(sha256sum requirements.txt | awk '{print $1}')"
OLD_HASH="$(cat "$REQ_HASH_FILE" 2>/dev/null || true)"
if [ "$UPGRADE" -eq 1 ]; then
  echo "[matrixhunt] --upgrade: aktualizuję zależności..."
  "$PIP" install --disable-pip-version-check --upgrade pip
  "$PIP" install --disable-pip-version-check --upgrade -r requirements.txt
  echo "$REQ_HASH" > "$REQ_HASH_FILE"
elif [ "$REQ_HASH" != "$OLD_HASH" ] || ! "$PY" -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  echo "[matrixhunt] instaluję zależności..."
  "$PIP" install --disable-pip-version-check --upgrade pip
  "$PIP" install --disable-pip-version-check -r requirements.txt
  echo "$REQ_HASH" > "$REQ_HASH_FILE"
fi

exec "$PY" backend/main.py "${APP_ARGS[@]}"
