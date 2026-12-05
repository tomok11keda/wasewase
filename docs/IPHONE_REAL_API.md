# iPhone ↔ 開発用 Django 接続手順（本番接続禁止）

Bundle ID: `com.wasewase.app.rn`（本番 `com.wasewase.app` を汚さない）

詳細チェックリスト: [IPHONE_DEVICE_VALIDATION.md](./IPHONE_DEVICE_VALIDATION.md)

## 1. Django（Mac / 開発 VM）

```bash
# Phase 5 tip を推奨（未作成時は Phase 4 / 現 worktree）
export WASE_DJANGO_ROOT=/workspace/.worktrees/rn-phase5
# または: WASE_DJANGO_ROOT=/path/to/tip ./mobile/scripts/run_local_django_for_iphone.sh

export DATABASE_PATH=/tmp/wase-rn-dev.sqlite3   # 使い捨て推奨
export DJANGO_DEBUG=1
export WASE_NATIVE_JWT_AUTH_ENABLED=1
export WASE_JWT_SIGNING_KEY='local-dev-jwt-signing-key-32bytes-min'
export BROWSE_MODE_GATE_ENABLED=0
export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,$(hostname -I | awk '{print $1}'),testserver"

python3 manage.py migrate --noinput
python3 scripts/seed_dev_synthetic_data.py   # 開発アカウントのみ
python3 manage.py runserver 0.0.0.0:8000
```

表示された `LAN_IP` を控える。Firewall で 8000/8081 を同一 Wi‑Fi から許可。

## 2. Expo（実 API）

```bash
cd mobile
cp -n .env.example .env.local
# EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000
# EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
# EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1

npm ci
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false \
  EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000 npm run start:go

# 画像 multipart / カスタム native が必要な場合は Dev Client:
# npx eas build --profile development --platform ios
# npm run start:iphone-local
```

本番ホスト（`wasewase.onrender.com` 等）は `assertLiveNetworkAllowed` / smoke で拒否される。

## 3. 自動スモーク（サーバー側）

```bash
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
SMOKE_EMAIL='rn-seed@waseda.jp' SMOKE_PASSWORD='DevOnlyPass123!' \
node mobile/scripts/smoke_real_api.mjs
# 成功時: REAL_API_SMOKE_OK

# 応答時間プローブ（FPS 断言なし）
node mobile/scripts/perf_probe_real_api.mjs
```

## 4. 実機待ちチェックリスト（エージェントは未実施）

- [ ] LAN 疎通（DisallowedHost / ATS）
- [ ] ログイン / SecureStore 復元 / refresh / logout
- [ ] Home 無限スクロール・再訪・100件 Feed
- [ ] 画像付き投稿・アップロード
- [ ] DM / Group DM / Requests
- [ ] 通知既読
- [ ] 時間割 / 履修 / 授業トーク
- [ ] フリマ取引チャット
- [ ] アカウント切替後のキャッシュ分離
- [ ] オフライン表示・キーボード

**実測 FPS / 初回 ms は Instruments でユーザー計測。捏造しない。**
