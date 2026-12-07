#!/usr/bin/env bash
# Single entry for iPhone Dev Client verification (no command spam).
# Requires: installed「わせわせ Dev」on device.
# Does NOT submit EAS builds or touch production.
#
# Modes:
#   default              → Django on LAN + Expo Dev Client --lan
#   WASE_EXPO_TUNNEL=1   → Django on LAN/tunnel-API + Expo Metro --tunnel
#   WASE_API_PUBLIC_BASE → override EXPO_PUBLIC_API_BASE_URL (must be local or allowlisted tunnel)
#
# IMPORTANT: Expo Tunnel only carries Metro. It does NOT proxy Django.
# If campus Wi-Fi blocks LAN, expose Django with a local-only tunnel, e.g.:
#   cloudflared tunnel --url http://127.0.0.1:8000
#   WASE_API_PUBLIC_BASE=https://xxxx.trycloudflare.com \
#   EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "=============================================="
echo " WaseWase — iPhone verify ONCE (Dev Client)"
echo "=============================================="
echo "Docs: docs/RN_DEVICE_VERIFY_ONCE.md"
echo ""
echo "Device checklist (human only — not claimed by this script):"
echo "  [ ] Login / logout / relaunch session (SecureStore)"
echo "  [ ] Tabs: ホーム → 見つける → 時間割 → 授業 → フリマ"
echo "  [ ] 見つける: 発見ハブ（話題/授業/フリマ）→ 検索切替"
echo "  [ ] 時間割: 授業名入力で候補 → 追加 / カレンダー CRUD"
echo "  [ ] 授業トーク開く / 口コミを書く CTA"
echo "  [ ] DM / notifications / profile / follow"
echo "  [ ] フリマ: 写真グリッド・詳細写真・出品"
echo "  [ ] Push permission + token register (needs Firebase plist in Dev Build)"
echo "  [ ] Logout unregisters token"
echo "  [ ] (Optional) receive + tap notification"
echo ""
echo "Login: demo@waseda.jp / demo-pass-123"
echo "Open: わせわせ Dev (NOT Expo Go)"
echo "=============================================="
echo ""

# Preflight: Firebase config for FCM (warn only)
IOS_GS="$ROOT/mobile/config/firebase/GoogleService-Info.plist"
AND_GS="$ROOT/mobile/config/firebase/google-services.json"
if [[ ! -f "$IOS_GS" ]]; then
  echo "WARN: missing $IOS_GS — iOS FCM registration will skip until added + Dev Build rebuild."
fi
if [[ ! -f "$AND_GS" ]]; then
  echo "WARN: missing $AND_GS — Android FCM may need google-services in the binary."
fi
echo ""

if [[ "${WASE_EXPO_TUNNEL:-0}" == "1" ]]; then
  echo "MODE: Expo Metro TUNNEL (JS/HMR only)."
  echo "      Django API must still be reachable from the phone via LAN or WASE_API_PUBLIC_BASE."
  export WASE_EXPO_TRANSPORT=tunnel
else
  echo "MODE: Expo Metro LAN (same Wi-Fi required)."
  export WASE_EXPO_TRANSPORT=lan
fi

if [[ -n "${WASE_API_PUBLIC_BASE:-}" ]]; then
  echo "API override: WASE_API_PUBLIC_BASE=$WASE_API_PUBLIC_BASE"
  case "$WASE_API_PUBLIC_BASE" in
    *wasewase.onrender.com*|*wasewase.com*)
      echo "REFUSING production API base"
      exit 2
      ;;
  esac
fi

export WASE_EXPO_MODE=client
export WASE_RUN_REAL_API_SMOKE="${WASE_RUN_REAL_API_SMOKE:-1}"
exec bash "$ROOT/mobile/scripts/dev_iphone_api.sh"
