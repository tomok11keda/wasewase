#!/usr/bin/env bash
# Stop tracked iPhone-dev Django + optional cloudflared API tunnel.
# Safe: only kills PIDs written under .data/pids/ by our scripts.
# Does NOT delete .data/iphone-dev.sqlite3 (preserves FCM tokens / seed users).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PID_DIR="$ROOT/.data/pids"
API_BASE_STATE_FILE="$ROOT/.data/iphone-api-base.url"
ENV_LOCAL="$ROOT/mobile/.env.local"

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

# Drop stale tunnel URL markers so the next run cannot silently reuse a dead host.
if [[ -f "$API_BASE_STATE_FILE" ]]; then
  echo "Clearing stale API base marker $(cat "$API_BASE_STATE_FILE" 2>/dev/null || true)"
  rm -f "$API_BASE_STATE_FILE"
fi
if [[ -f "$ENV_LOCAL" ]] && grep -q 'trycloudflare\.com\|ngrok\|loca\.lt' "$ENV_LOCAL" 2>/dev/null; then
  echo "NOTE: mobile/.env.local still has a tunnel URL — next verify:* rewrites it."
fi
echo "stop_iphone_dev done (sqlite/FCM data preserved under .data/)"
