# iPhone ↔ 開発用 Django 接続手順（本番接続禁止）

Bundle ID: `com.wasewase.app.rn`（本番 `com.wasewase.app` を汚さない）

## 1. Django（Mac / 開発 VM）

```bash
cd /workspace/.worktrees/rn-phase3   # または Phase4 統合 tip
# もしくは mobile から:
# WASE_DJANGO_ROOT=/path/to/tip ./mobile/scripts/run_local_django_for_iphone.sh

export DJANGO_DEBUG=1
export WASE_NATIVE_JWT_AUTH_ENABLED=1
export WASE_JWT_SIGNING_KEY='local-dev-jwt-signing-key-32bytes-min'
export BROWSE_MODE_GATE_ENABLED=0
export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,$(hostname -I | awk '{print $1}'),testserver"

python3 manage.py migrate --noinput
# テストユーザーは開発DBのみで作成（本番ユーザー禁止）
python3 manage.py runserver 0.0.0.0:8000
```

表示された `LAN_IP` を控える。Firewall で 8000/8081 を同一 Wi‑Fi から許可。

## 2. Expo（実 API）

```bash
cd mobile
cp .env.example .env.local
# EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000
# EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
# EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1

npm ci
# Expo Go で足りる画面:
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false \\
  EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000 npm run start:go

# 画像 multipart / カスタム native が必要な場合は Dev Client:
# npx eas build --profile development --platform ios
# npm run start:iphone-local
```

本番ホスト（`wasewase.onrender.com` 等）は `assertLiveNetworkAllowed` で拒否される。

## 3. 自動スモーク（サーバー側）

```bash
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \\
SMOKE_EMAIL='<dev-only>' SMOKE_PASSWORD='<dev-only>' \\
node mobile/scripts/smoke_real_api.mjs
```

成功時: `REAL_API_SMOKE_OK`

## 4. 実機待ちチェックリスト（エージェントは未実施）

- [ ] LAN 疎通（DisallowedHost / ATS）
- [ ] ログイン / SecureStore 復元 / refresh / logout
- [ ] Home 無限スクロール・再訪
- [ ] 画像付き投稿
- [ ] DM 送受信・長い履歴
- [ ] 通知既読
- [ ] フリマ取引チャット
- [ ] アカウント切替後のキャッシュ分離
- [ ] オフライン表示

**実測 FPS / 初回 ms は Instruments でユーザー計測。捏造しない。**
