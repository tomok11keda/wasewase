#!/usr/bin/env bash
# Start local/test Django for iPhone LAN testing. Never points at production.
set -euo pipefail

# Prefer newest RN tip. Override with WASE_DJANGO_ROOT.
if [[ -n "${WASE_DJANGO_ROOT:-}" ]]; then
  ROOT="$WASE_DJANGO_ROOT"
elif [[ -d /workspace/.worktrees/rn-phase5 ]]; then
  ROOT=/workspace/.worktrees/rn-phase5
elif [[ -d /workspace/.worktrees/rn-phase4 ]]; then
  ROOT=/workspace/.worktrees/rn-phase4
elif [[ -d /workspace/.worktrees/rn-phase3 ]]; then
  ROOT=/workspace/.worktrees/rn-phase3
elif [[ -d /workspace/.worktrees/rn-parity ]]; then
  ROOT=/workspace/.worktrees/rn-parity
elif [[ -d /workspace/.worktrees/iphone-sec ]]; then
  ROOT=/workspace/.worktrees/iphone-sec
else
  ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
fi

cd "$ROOT"

LAN_IP="${DJANGO_LAN_IP:-}"
if [[ -z "$LAN_IP" ]]; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
fi
LAN_IP="${LAN_IP:-127.0.0.1}"

export DJANGO_DEBUG=1
export WASE_NATIVE_JWT_AUTH_ENABLED=1
export WASE_JWT_SIGNING_KEY="${WASE_JWT_SIGNING_KEY:-local-dev-jwt-signing-key-32bytes-min}"
export BROWSE_MODE_GATE_ENABLED=0
# Include phone-reachable LAN IP (do not use * in non-DEBUG production).
export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,${LAN_IP},testserver"
mkdir -p "$ROOT/.data"
export DATABASE_PATH="${DATABASE_PATH:-$ROOT/.data/iphone-dev.sqlite3}"
unset DATABASE_URL || true

echo "ROOT=${ROOT}"
echo "LAN_IP=${LAN_IP}"
echo "ALLOWED_HOSTS=${DJANGO_ALLOWED_HOSTS}"
echo "DATABASE_PATH=${DATABASE_PATH}"
echo "Starting Django on 0.0.0.0:8000 (JWT ON, browse gate OFF)"
echo "On iPhone set EXPO_PUBLIC_API_BASE_URL=http://${LAN_IP}:8000"
echo "Prefer: npm run dev:iphone:api"

python3 scripts/prepare_iphone_dev_db.py
python3 manage.py runserver 0.0.0.0:8000
