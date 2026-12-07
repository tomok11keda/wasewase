#!/usr/bin/env bash
# Single entry for iPhone Dev Client verification (no command spam).
# Requires: installed「わせわせ Dev」on device + same Wi-Fi.
# Does NOT submit EAS builds or touch production.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "=============================================="
echo " WaseWase — iPhone verify ONCE (Dev Client)"
echo "=============================================="
echo "Docs: docs/RN_DEVICE_VERIFY_ONCE.md"
echo ""
echo "Checklist while the app is open:"
echo "  [ ] Login / logout / relaunch session"
echo "  [ ] Tabs: ホーム → 見つける → 時間割 → 授業 → フリマ"
echo "  [ ] DM / notifications / profile"
echo "  [ ] Push permission + token register"
echo "  [ ] Logout unregisters token"
echo "  [ ] (Optional) receive + tap notification"
echo ""
echo "Login: demo@waseda.jp / demo-pass-123"
echo "Open: わせわせ Dev (NOT Expo Go)"
echo "=============================================="
echo ""

# Preflight: Firebase config for FCM (warn only — Android/APNs fallback may still work)
IOS_GS="$ROOT/mobile/config/firebase/GoogleService-Info.plist"
AND_GS="$ROOT/mobile/config/firebase/google-services.json"
if [[ ! -f "$IOS_GS" ]]; then
  echo "WARN: missing $IOS_GS — iOS FCM registration will skip until added + Dev Build rebuild."
fi
if [[ ! -f "$AND_GS" ]]; then
  echo "WARN: missing $AND_GS — Android FCM may need google-services in the binary."
fi
echo ""

export WASE_EXPO_MODE=client
exec bash "$ROOT/mobile/scripts/dev_iphone_api.sh"
