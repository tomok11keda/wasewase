#!/usr/bin/env bash
# Stop tracked iPhone-dev Django + optional cloudflared API tunnel.
# Safe: only kills PIDs written under .data/pids/ by our scripts.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PID_DIR="$ROOT/.data/pids"

stop_pidfile() {
  local name="$1"
  local file="$PID_DIR/${name}.pid"
  if [[ ! -f "$file" ]]; then
    echo "No tracked $name pid"
    return 0
  fi
  local old
  old="$(cat "$file" || true)"
  if [[ -n "$old" ]] && kill -0 "$old" 2>/dev/null; then
    echo "Stopping $name pid=$old"
    kill "$old" 2>/dev/null || true
    sleep 1
    if kill -0 "$old" 2>/dev/null; then
      kill -9 "$old" 2>/dev/null || true
    fi
  else
    echo "$name pid file stale ($old)"
  fi
  rm -f "$file"
}

mkdir -p "$PID_DIR"
stop_pidfile django
stop_pidfile cloudflared
echo "stop_iphone_dev done"
