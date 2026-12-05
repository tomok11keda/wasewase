# iPhone ↔ 開発用 Django 接続手順（本番接続禁止）

Bundle ID: `com.wasewase.app.rn`（本番 `com.wasewase.app` を汚さない）

詳細チェックリスト・Expo Go / Dev Client 方針: [IPHONE_DEVICE_VALIDATION.md](./IPHONE_DEVICE_VALIDATION.md)

## 1. Django（macOS / 開発 VM）

```bash
export WASE_DJANGO_ROOT=/path/to/phase5-tip
export DATABASE_PATH=/tmp/wase-rn-dev.sqlite3
./mobile/scripts/run_local_django_for_iphone.sh
```

**推奨（ワンコマンド）:** [IPHONE_ONECLICK.md](./IPHONE_ONECLICK.md) → `npm run dev:iphone:api`

合成アカウント（手動）:

```bash
DATABASE_PATH=/tmp/wase-rn-dev.sqlite3 \
python3 scripts/prepare_iphone_dev_db.py
# PRIMARY_EMAIL=demo@waseda.jp PASSWORD=demo-pass-123
```

## 2. Expo（実 API）

```bash
cd mobile
# EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000
# EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false

# Expo Go（簡易疎通）
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false \
  EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000 npm run start:go

# 画像 / SecureStore 本線は Dev Client:
# npx eas build --profile development --platform ios
# npm run start:iphone-local
```

## 3. Backend スモーク（実機不要）

```bash
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
SMOKE_EMAIL='demo@waseda.jp' SMOKE_PASSWORD='demo-pass-123' \
npm run smoke:real-api
# REAL_API_SMOKE_OK — Backend only; iPhone UI は実機待ち
```

## 4. 実機待ち

ユーザーが `IPHONE_DEVICE_VALIDATION.md` のチェックリストを埋めるまで、UI 成功と報告しない。
