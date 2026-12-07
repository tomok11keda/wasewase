# iPhone 実API — ワンコマンド起動

本番 API / 本番 DB / 本番アカウントは使いません。  
Bundle ID: `com.wasewase.app.rn`

> **最短ルートの要約:** [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md)  
> Simulator.app 探索や Expo Web 本線化は避け、既存 Dev Client + 本スクリプトを使う。

> **Expo Go 経路は一時的な疎通用です。**  
> 実機の本線は **Development Build（Dev Client）** — 手順は  
> **[IPHONE_DEV_BUILD.md](./IPHONE_DEV_BUILD.md)** を優先してください  
> （`eas build --profile development` → `npm run dev:iphone:client`）。

## 推奨: Dev Client ワンコマンド（Mac）

**前提:** 「わせわせ Dev」が実機にインストール済み（上記 Dev Build ドキュメント）。

```bash
cd /path/to/wasewase
npm run dev:iphone:client
```

Django seed + `mobile/.env.local`（LAN API）+ `expo start --dev-client --lan`。

## レガシー: Expo Go ワンコマンド

**Mac（iPhone と同じ Wi‑Fi）の Terminal で:**

```bash
cd /path/to/wasewase          # Phase 5/6 tip のクローン / worktree
npm run dev:iphone:api
```

これだけで:

1. 開発用 SQLite（`.data/iphone-dev.sqlite3`）を用意
2. migration 適用
3. 開発ユーザー作成（idempotent）
4. Django を `0.0.0.0:8000` で起動
5. ログイン API を検証（トークンは表示しない）
6. `mobile/.env.local` に LAN API URL を書く
7. Expo Go（**LAN**）を起動して QR を表示

### iPhone（Expo Go）

1. Expo Go で QR を読む  
2. ログイン画面は **そのまま** 送信:
   - メール: `demo@waseda.jp`
   - パス: `demo-pass-123`
3. DM 確認用 2人目: `rn-buddy1@waseda.jp` / 同じパスワード

### 止めるとき

```bash
kill "$(cat .data/pids/django.pid)"
# Terminal で Ctrl+C → Expo 停止
```

## 重要（よくある失敗）

| 症状 | 原因 | 対処 |
|------|------|------|
| ログインできない | 旧 seed が無く `demo@` が未作成 / mock 資格情報で空 DB | `npm run prepare:iphone-db` 後に再起動 |
| `LOGIN_API_PROBE` 401 `unauthorized` | 別プロセスが :8000 を占有 / Browse gate が native を遮断 | 占有プロセスを kill、または `WASE_DJANGO_PORT=8010 npm run dev:iphone:api`（tip は native を allowlist 済み） |
| QR は出るが API 不通 | Expo **tunnel** だけ使い Django に届かない | 必ず LAN（`--lan`）と同一 Wi‑Fi。Dev Client でも Metro+API 到達が必要 |
| DisallowedHost | LAN IP 未許可 | スクリプトが ALLOWED_HOSTS に LAN を入れる |
| Cloud Agent 上で実行 | iPhone から VM に到達不能 | **Mac 上で** `npm run dev:iphone:client` または `dev:iphone:api` |
| Expo Go で画像 / SecureStore 失敗 | Expo Go 制限 | **Dev Client**（[IPHONE_DEV_BUILD.md](./IPHONE_DEV_BUILD.md)） |

`IPHONE_READY=0` と出たら、スクリプトは API 到達可能とは主張しません。

## 分割コマンド（任意）

```bash
# DB だけ用意
npm run prepare:iphone-db

# 既に Django が動いているとき Backend スモーク
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
SMOKE_EMAIL='demo@waseda.jp' SMOKE_PASSWORD='demo-pass-123' \
npm --prefix mobile run smoke:real-api

# Metro only（Dev Client、.env.local 済み）
npm --prefix mobile run start:iphone-local
```

## 実機待ち（エージェント未実施）

- SecureStore 復元の体感
- 画像 multipart（**Dev Client 推奨**）
- オフライン復帰 UI
