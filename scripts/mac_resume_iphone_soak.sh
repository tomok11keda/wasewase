#!/usr/bin/env bash
# Mac handoff: resume RN iPhone soak against disposable sqlite (not Render).
# - Backs up .data/iphone-dev*.sqlite3 first
# - Does not touch production / EAS production / App Store
# - Reuses existing DB; prepare is migrate+idempotent seed (resets demo password)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== refuse prod pointers =="
if [[ -n "${DATABASE_URL:-}" ]]; then
  echo "REFUSING: unset DATABASE_URL before soak" >&2
  exit 1
fi
case "${EXPO_PUBLIC_API_BASE_URL:-}" in
  *onrender*|*wasewase.com*)
    echo "REFUSING: EXPO_PUBLIC_API_BASE_URL points at production" >&2
    exit 1
    ;;
esac

mkdir -p .data/backups
TS="$(date -u +%Y%m%dT%H%M%SZ)"
for f in .data/iphone-dev.sqlite3 .data/iphone-dev-p0.sqlite3; do
  if [[ -f "$f" ]]; then
    cp -a "$f" ".data/backups/$(basename "$f").${TS}.bak"
    echo "BACKUP $f -> .data/backups/$(basename "$f").${TS}.bak"
  fi
done

echo "== optional prepare (idempotent seed; resets demo@ password to demo-pass-123) =="
if [[ "${WASE_SKIP_PREPARE:-0}" == "1" ]]; then
  echo "SKIP prepare:iphone-db (WASE_SKIP_PREPARE=1)"
else
  # migrate + get_or_create seed; does not delete DevicePushToken rows
  npm --prefix mobile run prepare:iphone-db
fi

echo "== start local API + Metro Dev Client =="
echo "Tip: campus Wi-Fi → WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1"
cd mobile
exec npm run verify:iphone:once
