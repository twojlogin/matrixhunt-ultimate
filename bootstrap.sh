#!/usr/bin/env bash
# Bootstrap MatrixHunt Ultimate — tworzy .venv, instaluje zależności
# i (jeśli terminal) wchodzi do aktywowanego środowiska.
# Użycie: ./bootstrap.sh [--clean]
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

CLEAN=0
for arg in "$@"; do
  case "$arg" in
    --clean)
      CLEAN=1
      ;;
    -h|--help)
      echo "Użycie: ./bootstrap.sh [--clean]"
      echo "  --clean  usuwa stare .venv i stawia środowisko od nowa"
      exit 0
      ;;
    *)
      echo "Nieznana opcja: $arg" >&2
      echo "Użycie: ./bootstrap.sh [--clean]" >&2
      exit 2
      ;;
  esac
done

if [ "$CLEAN" -eq 1 ] && [ -d "$ROOT/.venv" ]; then
  echo "[bootstrap] --clean: usuwam stare .venv..."
  rm -rf "$ROOT/.venv"
fi

echo "[bootstrap] tworzę .venv..."
python3 -m venv .venv
.venv/bin/python -m pip install --disable-pip-version-check --upgrade pip
.venv/bin/pip install --disable-pip-version-check -r requirements.txt
echo "[bootstrap] gotowe."

# Aktywacja działa tylko w bieżącym procesie, więc dla terminala
# uruchamiamy nową powłokę z aktywnym .venv.
if [ -t 0 ]; then
  # shellcheck disable=SC1091
  source .venv/bin/activate
  exec "${SHELL:-/bin/bash}"
else
  echo "Aktywuj ręcznie: source .venv/bin/activate"
fi
