#!/usr/bin/env bash
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="${MH_RUN_DIR:-${TMPDIR:-/tmp}/matrixhunt-${USER:-u}}"
PID_FILE="$RUN_DIR/vp.pid"
PORT_FILE="$RUN_DIR/port.txt"

found=0
declare -A SEEN=()

show_pid() {
  local pid="$1" label="$2"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  [ -n "${SEEN[$pid]+x}" ] && return 0
  SEEN[$pid]=1
  local cmd port cwd
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || ps -p "$pid" -o args= 2>/dev/null || true)"
  cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
  port="$(ss -ltnp 2>/dev/null | grep -E "pid=$pid," | sed -n 's/.*:\([0-9][0-9]*\) .*/\1/p' | head -1 || true)"
  echo "[status] $label: PID $pid${port:+ port $port}"
  echo "  cmd: $cmd"
  [ -n "$cwd" ] && echo "  cwd: $cwd"
  found=1
}

# 1) Procesy po ścieżce repo (start.sh/run.sh)
while IFS= read -r pid; do
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || continue
  exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null || true)"
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
  if [[ "$exe" == *python* ]] && [[ "$cmd" == *"$DIR/backend/main.py"* || "$cmd" == *"backend/main.py"* ]]; then
    show_pid "$pid" "MatrixHunt (main.py) DZIAŁA"
  fi
done < <(pgrep -f "$DIR/backend/main.py" 2>/dev/null || true)

# 2) Procesy python main.py z katalogu repo (weryfikuj.sh uruchamia z backend/)
while IFS= read -r pid; do
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || continue
  cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
  exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null || true)"
  if [[ "$cwd" == "$DIR/backend" || "$cwd" == "$DIR" ]] && [[ "$cmd" == *"main.py"* ]] && [[ "$exe" == *python* ]]; then
    show_pid "$pid" "MatrixHunt (weryfikuj.sh/main.py) DZIAŁA"
  fi
done < <(pgrep -f "python.*main\.py" 2>/dev/null || true)

# 3) PID file z weryfikuj.sh
if [ -f "$PID_FILE" ]; then
  VPID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ "${VPID:-}" =~ ^[1-9][0-9]*$ ]] && kill -0 "$VPID" 2>/dev/null; then
    PORT="$(cat "$PORT_FILE" 2>/dev/null || true)"
    show_pid "$VPID" "MatrixHunt (weryfikuj.sh PID file) DZIAŁA${PORT:+, port $PORT}"
  else
    echo "[status] Stary PID file weryfikuj.sh (proces nie żyje): $PID_FILE"
  fi
else
  echo "[status] Brak PID file weryfikuj.sh ($PID_FILE)."
fi

if [ "$found" -eq 0 ]; then
  echo "[status] MatrixHunt NIE działa."
  exit 1
fi

exit 0
