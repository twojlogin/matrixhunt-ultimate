#!/usr/bin/env bash
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="${MH_RUN_DIR:-${TMPDIR:-/tmp}/matrixhunt-${USER:-u}}"
PID_FILE="$RUN_DIR/vp.pid"

declare -A SEEN=()
PIDS=()

add_pid() {
  local pid="$1"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 0
  [ "$pid" = "$$" ] && return 0
  kill -0 "$pid" 2>/dev/null || return 0
  if [ -z "${SEEN[$pid]+x}" ]; then
    SEEN[$pid]=1
    PIDS+=("$pid")
  fi
}

# 1) Procesy po ścieżce repo (start.sh/run.sh: .../python backend/main.py)
while IFS= read -r pid; do
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || continue
  exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null || true)"
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
  if [[ "$exe" == *python* ]] && [[ "$cmd" == *"$DIR/backend/main.py"* || "$cmd" == *"backend/main.py"* ]]; then
    add_pid "$pid"
  fi
done < <(pgrep -f "$DIR/backend/main.py" 2>/dev/null || true)

# 2) Procesy `python main.py` odpalone z backend/ (weryfikuj.sh)
while IFS= read -r pid; do
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || continue
  cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
  exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null || true)"
  if [[ "$cwd" == "$DIR/backend" || "$cwd" == "$DIR" ]] && [[ "$cmd" == *"main.py"* ]] && [[ "$exe" == *python* ]]; then
    add_pid "$pid"
  fi
done < <(pgrep -f "python.*main\.py" 2>/dev/null || true)

# 3) PID file z weryfikuj.sh
if [ -f "$PID_FILE" ]; then
  VPID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ "${VPID:-}" =~ ^[1-9][0-9]*$ ]]; then
    add_pid "$VPID"
  fi
fi

if [ "${#PIDS[@]}" -eq 0 ]; then
  echo "MatrixHunt nie działa."
  # posprzątaj stary pidfile, jeśli został
  if [ -f "$PID_FILE" ]; then
    VPID="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ ! "${VPID:-}" =~ ^[1-9][0-9]*$ ]] || ! kill -0 "$VPID" 2>/dev/null; then
      rm -f "$PID_FILE" "$RUN_DIR/port.txt"
      echo "Usunięto stary PID file weryfikuj.sh."
    fi
  fi
  exit 0
fi

echo "Zatrzymuję MatrixHunt (${PIDS[*]})..."
kill "${PIDS[@]}" 2>/dev/null || true
sleep 1

# domknij, co zostało
STILL=()
for pid in "${PIDS[@]}"; do
  if kill -0 "$pid" 2>/dev/null; then STILL+=("$pid"); fi
done
if [ "${#STILL[@]}" -gt 0 ]; then
  echo "Wymuszam zatrzymanie (${STILL[*]})..."
  kill -9 "${STILL[@]}" 2>/dev/null || true
fi

# posprzątaj pidfile weryfikuj.sh, jeśli wskazywał na zatrzymany proces
if [ -f "$PID_FILE" ]; then
  VPID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ ! "${VPID:-}" =~ ^[1-9][0-9]*$ ]] || ! kill -0 "$VPID" 2>/dev/null; then
    rm -f "$PID_FILE" "$RUN_DIR/port.txt"
  fi
fi

echo "Zatrzymane."
