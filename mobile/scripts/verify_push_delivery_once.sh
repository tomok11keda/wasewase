#!/usr/bin/env bash
# Mac-side Push delivery prep (isolated SQLite only).
# Does NOT claim device receive success. Does NOT touch production.
#
# Typical:
#   PUSH_NOTIFICATIONS_ENABLED=1 \
#   FIREBASE_CREDENTIALS_PATH=$HOME/.secrets/wasewase-firebase-admin.json \
#   WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 \
#   npm run verify:push:delivery
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "=============================================="
echo " WaseWase — Push delivery ONCE (Mac + iPhone)"
echo "=============================================="
echo "Docs: docs/RN_PUSH_E2E.md"
echo "Refuse: production DB/API/campaigns, secret commits, EAS submit"
echo ""

# --- Safety ---
if [[ -n "${DATABASE_URL:-}" && "${WASE_ALLOW_DATABASE_URL:-}" != "1" ]]; then
  echo "REFUSING: DATABASE_URL is set (possible production)."
  exit 2
fi
case "${WASE_API_PUBLIC_BASE:-}" in
  *wasewase.onrender.com*|*wasewase.com*)
    echo "REFUSING production WASE_API_PUBLIC_BASE"
    exit 2
    ;;
esac

IOS_GS="$ROOT/mobile/config/firebase/GoogleService-Info.plist"
if [[ ! -f "$IOS_GS" ]]; then
  echo "WARN: missing GoogleService-Info.plist at $IOS_GS"
  echo "      If the installed Dev Build already embeds Firebase for"
  echo "      com.wasewase.app.rn, FCM may still work without a local file."
  echo "      Missing plist here only blocks NEW EAS archives from this Mac."
else
  BYTES="$(wc -c <"$IOS_GS" | tr -d ' ')"
  echo "OK: GoogleService-Info.plist present (bytes=$BYTES; contents not printed)"
fi

echo ""
echo "--- doctor:push (no secrets) ---"
set +e
DJANGO_DEBUG=1 DATABASE_PATH="${DATABASE_PATH:-$ROOT/.data/iphone-dev.sqlite3}" \
  /usr/bin/env python3 "$ROOT/scripts/doctor_push_dev.py"
DOC_RC=$?
set -e
echo "doctor_exit=$DOC_RC"
echo ""

CREDS_OK=0
if [[ -n "${FIREBASE_CREDENTIALS_PATH:-}" && -f "${FIREBASE_CREDENTIALS_PATH}" ]]; then
  CREDS_OK=1
elif [[ -n "${FIREBASE_CREDENTIALS_JSON:-}" ]]; then
  CREDS_OK=1
fi

if [[ "$CREDS_OK" != "1" ]]; then
  echo "BLOCKER: Firebase Admin credentials not available to this shell."
  echo "Use an EXISTING service account JSON (do not mint a new key unless needed):"
  echo "  Firebase Console → Project settings → Service accounts"
  echo "  → Generate new private key ONLY if you have no local JSON already"
  echo "Then (git 外のパス):"
  echo "  export FIREBASE_CREDENTIALS_PATH=\$HOME/.secrets/wasewase-firebase-admin.json"
  echo "  export PUSH_NOTIFICATIONS_ENABLED=1"
  echo ""
fi

if [[ "${PUSH_NOTIFICATIONS_ENABLED:-}" != "1" && "${PUSH_NOTIFICATIONS_ENABLED:-}" != "true" ]]; then
  echo "BLOCKER: set PUSH_NOTIFICATIONS_ENABLED=1 for Django FCM send."
  echo ""
fi

echo "After iPhone registers, in another terminal (same DB/env):"
echo "  cd $ROOT"
echo "  unset DATABASE_URL"
echo "  export DJANGO_DEBUG=1 DATABASE_PATH=.data/iphone-dev.sqlite3"
echo "  export PUSH_NOTIFICATIONS_ENABLED=1"
echo "  export FIREBASE_CREDENTIALS_PATH=…   # same as above"
echo "  python3 manage.py send_dev_push_probe --email demo@waseda.jp"
echo "  python3 manage.py send_dev_push_probe --email demo@waseda.jp --send"
echo ""
echo "iPhone checklist (human — not claimed by this script):"
echo "  [ ] Open わせわせ Dev (NOT Expo Go)"
echo "  [ ] Login demo@waseda.jp / demo-pass-123"
echo "  [ ] Allow notifications"
echo "  [ ] DevDiagnostics → pushFcmPrefix != none"
echo "  [ ] Background the app → receive probe → tap → /notifications"
echo "  [ ] Logout → token cleared; re-login → re-register"
echo ""

export WASE_EXPO_MODE=client
export WASE_RUN_REAL_API_SMOKE="${WASE_RUN_REAL_API_SMOKE:-1}"
if [[ "${WASE_EXPO_TUNNEL:-0}" == "1" || "${WASE_START_API_TUNNEL:-0}" == "1" ]]; then
  export WASE_EXPO_TRANSPORT=tunnel
  export WASE_EXPO_TUNNEL=1
fi
# Prefer API tunnel for campus Wi-Fi when not explicitly overridden.
if [[ -z "${WASE_API_PUBLIC_BASE:-}" && "${WASE_START_API_TUNNEL:-}" == "" ]]; then
  echo "TIP: campus Wi-Fi → WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:push:delivery"
fi

exec bash "$ROOT/mobile/scripts/verify_iphone_once.sh"
