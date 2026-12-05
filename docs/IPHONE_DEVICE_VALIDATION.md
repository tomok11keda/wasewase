# iPhone 実機検証パッケージ（Phase 5 Validation Gate）

エージェントは実機操作を行いません。以下は**ユーザー向け**手順です。
成功扱いにできるのは、ユーザーがチェックを付けた項目のみです。

Bundle ID: `com.wasewase.app.rn`  
本番 API / 本番 Bundle / Capacitor 置換は禁止。

## 0. Expo Go vs Development Build（SDK 58）

| 経路 | 用途 | 注意 |
|------|------|------|
| **Expo Go** (`npm run start:go` + live flags) | ログイン、Feed、DMテキスト、時間割、履修、設定の疎通 | カスタム Bundle ID / ATS の完全制御不可。LAN HTTP は端末・OS次第 |
| **EAS Development Build** (`eas.json` → `development`) | SecureStore・画像 multipart・実機 Bundle `com.wasewase.app.rn`・Local Networking | **推奨**（実API検証の本線） |
| Production EAS / OTA | **禁止**（このゲートでは実行しない） | |

依存（SDK 58）: `expo-secure-store`・`expo-image-picker`・`expo-dev-client`・`expo-router`・FlashList・TanStack Query。  
画像アップロード・アバター・出品作成で失敗したら Dev Client へ切り替える。

## 1. macOS / 開発ホスト — Django

```bash
# tip を明示（このリポジトリの Phase 5 tip）
export WASE_DJANGO_ROOT=/path/to/wasewase   # 例: rn-phase5 worktree
export DATABASE_PATH=/tmp/wase-rn-dev.sqlite3
cd "$WASE_DJANGO_ROOT"

# JWT + LAN（本番 secrets 不使用）
export DJANGO_DEBUG=1
export WASE_NATIVE_JWT_AUTH_ENABLED=1
export WASE_JWT_SIGNING_KEY='local-dev-jwt-signing-key-32bytes-min'
export BROWSE_MODE_GATE_ENABLED=0
# macOS で LAN IP が取れない場合は手動指定:
# export DJANGO_LAN_IP=192.168.x.x
./mobile/scripts/run_local_django_for_iphone.sh
```

別ターミナルで合成データ:

```bash
cd "$WASE_DJANGO_ROOT"
DATABASE_PATH=/tmp/wase-rn-dev.sqlite3 \
WASE_DEV_SEED_EMAIL='rn-seed@waseda.jp' \
WASE_DEV_SEED_PASSWORD='DevOnlyPass123!' \
WASE_DEV_SEED_POSTS=120 \
WASE_DEV_SEED_DM_MESSAGES=80 \
python3 scripts/seed_dev_synthetic_data.py
# → SEED_OK / PRIMARY_EMAIL / PASSWORD / DM_ROOM_ID
```

## 2. Expo（実 API）

```bash
cd mobile
cp -n .env.example .env.local
# .env.local:
# EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000
# EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
# EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1

npm ci

# A) Expo Go 疎通（簡易）
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true \
EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false \
EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000 \
npm run start:go

# B) Development Build（推奨）
# npx eas build --profile development --platform ios
# npm run start:iphone-local
```

本番ホストはクライアント allowlist / smoke で拒否。

## 3. サーバー側スモーク（実機不要 = Backend 成功）

```bash
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
SMOKE_EMAIL='rn-seed@waseda.jp' \
SMOKE_PASSWORD='DevOnlyPass123!' \
npm run smoke:real-api
# → REAL_API_SMOKE_OK

npm run perf:probe
# → PERF_PROBE_OK（壁時計のみ。FPS 断言なし）
```

## 4. 性能再現手順（実機 / 開発ビルド）

seed 済み前提（投稿≥100、DM≥80）:

1. Home 初回表示 → 停止時間をメモ（未測定なら空欄）
2. Feed を下端までスクロール（100件）
3. 画像付き投稿を開く / アップロード（Dev Client）
4. DM ルーム（seed の buddy1）で長履歴スクロール
5. タブ切替（Home ↔ Discover ↔ Timetable）を 10 往復
6. 画面を戻る（スタック pop）
7. キーボード開閉（DM / compose）
8. Airplane Mode ON→OFF でエラー表示と復帰

| 項目 | 実測 | メモ |
|------|------|------|
| Home 初回 | 未測定 / ___ s | |
| Feed スクロール | 未測定 / 滑らか / カクつき | |
| 長 DM | 未測定 | |
| キーボード | 未測定 | |
| 画像 | 未測定 | |
| API wall-clock | `perf:probe` のログを添付 | |

## 5. 実機チェックリスト（ユーザー記入）

### 接続・認証
- [ ] LAN 疎通（DisallowedHost / ATS）
- [ ] JWT ログイン
- [ ] SecureStore セッション復元
- [ ] refresh / logout / 再ログイン
- [ ] 本番ホスト誤設定時に拒否

### 機能
- [ ] Home / 投稿作成 / 詳細・返信
- [ ] 画像アップロード（Dev Client）
- [ ] プロフィール / ブックマーク
- [ ] DM 1:1 / Group DM / Requests
- [ ] 通知既読
- [ ] 時間割 / 履修 / 授業トーク
- [ ] フリマ取引・出品
- [ ] 組織一覧・詳細
- [ ] 設定・ログアウト
- [ ] オフライン表示

**実機未確認は「実機待ち」。推測で成功にしない。**

## 6. トラブルシュート

| 症状 | 確認 |
|------|------|
| DisallowedHost | `DJANGO_ALLOWED_HOSTS` に LAN IP |
| 接続タイムアウト | 同一 Wi‑Fi / Firewall 8000・8081 |
| Expo Go で画像失敗 | Dev Client |
| 401 | JWT env・時刻・refresh |
| 本番に飛びそう | `ALLOW_LIVE_NETWORK` + host allowlist |
