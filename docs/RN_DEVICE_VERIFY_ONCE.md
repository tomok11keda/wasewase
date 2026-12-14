# iPhone 実機検証 — ワンショット手順

目的: **コマンド連打なし**で、1 回の Development Build で主要タブ + 実 API + Push 登録を検証する。

Agents は EAS 送信・実機操作をしない。以下は **Mac + 実機** の人間作業。

基準 tip: `main` @ `1b2107e`（linked-profiles #75/#76/#78 + AR-P0 pack #79）  
Linked-profile soak: [`AR_P0_DEC16.md`](./AR_P0_DEC16.md)

---

## ユーザーが行う操作（最大 3 ステップ）

1. **Firebase 配置** — `com.wasewase.app.rn` 用に  
   `mobile/config/firebase/GoogleService-Info.plist` と  
   `mobile/config/firebase/google-services.json` を置く（Git には入れない）。  
   APNs Auth Key を Firebase iOS アプリにリンクする。  
   ```bash
   cd mobile && npm run verify:eas-firebase-archive
   ```
2. **Dev Build 1 回**（エージェントは送信しない）  
   ```bash
   cd mobile && npm ci
   eas login
   eas device:create   # 未登録端末のみ
   eas build --profile development --platform ios
   ```  
   ビルドを実機に入れて「わせわせ Dev」を開く。  
   **要件:** Xcode **≥ 26.2**（RNFirebase v27 / firebase-ios-sdk 13.x）、実機のみ。
3. **日常検証 1 コマンド**（Mac）  
   ```bash
   npm run verify:iphone:once
   ```  
   iPhone: `demo@waseda.jp` / `demo-pass-123` → 下のチェックリスト。

---

## Expo Tunnel と Django API（重要）

| 経路 | 何が届くか | 大学 Wi‑Fi でよくある結果 |
|------|------------|---------------------------|
| Expo `--tunnel` | **Metro だけ**（JS / HMR） | アプリは起動するが API は失敗しがち |
| LAN `http://192.168.x.x:8000` | Django 実 API | 同一 Wi‑Fi かつ AP isolation 無しなら本線 |
| Django 用 ephemeral tunnel | Django だけを安全に公開 | キャンパス Wi‑Fi 向け代替 |

**Tunnel ≠ API。** Metro が繋がっても `EXPO_PUBLIC_API_BASE_URL` へ届かなければログインは失敗します。

### キャンパス Wi‑Fi 向け（任意）

**推奨（1 コマンド）:** Django 用 Cloudflare Quick Tunnel をスクリプトが起動し、
`mobile/.env.local` と DEBUG 限定 `ALLOWED_HOSTS`（`.trycloudflare.com` 等。本番 `*` 禁止）へ同期する。  
**公開 URL が Django 本体に届く（502 ではない）まで Expo は起動しない。** 失敗時は誤成功せず、復旧コマンドを 1 行だけ出す。

```bash
WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once
# 停止: Ctrl-C または npm run stop:iphone:dev
# 502/古い Tunnel URL のとき:
# npm run stop:iphone:dev && unset WASE_API_PUBLIC_BASE && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once
```

手動（従来）:

```bash
# Terminal A — after verify:iphone:once started Django, or manually:
cloudflared tunnel --url http://127.0.0.1:8000
# → https://xxxx.trycloudflare.com

# Terminal B
WASE_API_PUBLIC_BASE=https://xxxx.trycloudflare.com \
EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1 \
WASE_EXPO_TUNNEL=1 \
npm run verify:iphone:once
```

`EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1` は `*.trycloudflare.com` / `*.ngrok*` / `*.loca.lt` のみ許可し、`wasewase.onrender.com` は拒否します。  
Push E2E: [`RN_PUSH_E2E.md`](./RN_PUSH_E2E.md)

---

## 0. 前提メモ

- Bundle / package は **`com.wasewase.app.rn`**
- 使い捨て SQLite: `.data/iphone-dev.sqlite3`（Postgres / 未知 sqlite は拒否。許可された `sqlite:///…/.data/iphone-dev*.sqlite3` は doctor/probe で可）
- JWT ON / Browse gate OFF
- Capacitor 本番は変更しない

---

## 1. `verify:iphone:once` がやること

```bash
npm run verify:iphone:once
# Metro tunnel:
WASE_EXPO_TUNNEL=1 npm run verify:iphone:once
```

- 開発 SQLite 準備 + migrate + demo / buddy ユーザー
- Django `0.0.0.0:8000`
- `mobile/.env.local` に API base を書く
- **実 API smoke**（`scripts/smoke_real_api.mjs`）を 127.0.0.1 に対して実行
- Metro Dev Client（LAN または `--tunnel`）
- Firebase ファイルが無い場合は WARN のみ

止める: Terminal で Ctrl+C（子プロセス掃除）

HTTP smoke だけ先に回す:

```bash
# Django 起動後
cd mobile
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 npm run smoke:real-api
```

---

## 2. 実機チェックリスト（スクリプトは成功扱いしない）

| # | 項目 | 結果 |
|---|------|------|
| 1 | ログイン / ログアウト / 再起動後セッション（SecureStore） | |
| 2 | タブ: ホーム → 見つける → 時間割 → 授業 → フリマ | |
| 3 | ホーム投稿・いいね・返信 | |
| 4 | プロフィール・フォロー | |
| 5 | DM / 通知一覧 | |
| 6 | 時間割: コマタップ → 授業名入力で候補 → 追加 / フリー保存 / カレンダー CRUD | |
| 7 | 授業: 検索（ミクロ等）・詳細・授業トーク開く・口コミ CTA | |
| 8 | フリマ: 2列写真グリッド・詳細写真・売り切れ表示・出品 | |
| 8b | 見つける: 空検索で発見ハブ（話題/授業/フリマ）→ 検索切替 | |
| 9 | 通知許可 → FCM 取得 → Push 登録（Dev Diagnostics / `DevicePushToken`） | 実機未検証 |
| 10 | ログアウトでトークン解除 / 再ログイン再登録 | 実機未検証 |
| 11 | `send_dev_push_probe --send` → foreground / background / terminated 受信 | 実機未検証 |
| 12 | 通知タップ → deep link 画面 | 実機未検証 |
| 13 | プロフィール追加 → A→B→A 切替 → 兄弟削除 / 完全退会 → ログアウト | 実機未検証 — [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) §1 |
| 14 | 切替後に同一 FCM がアクティブ user へ再バインド（行は1件） | 実機未検証 — §2 |
| 15 | 切替後にホーム/DM/下書きが前プロフィールを残さない | 実機未検証 — §3 |

Push **配送**はローカル Django に Firebase Admin + `PUSH_NOTIFICATIONS_ENABLED=1` が必要。  
`npm run doctor:push` で資格情報の有無のみ確認（秘密は出さない）。  
**実機未検証を成功扱いしない。**

---

## 3. やってはいけないこと

| 禁止 | 代わり |
|------|--------|
| 本番 Render / 本番 DB | `.data/iphone-dev.sqlite3` |
| 本番 API へ書き込み | ローカル / allowlisted tunnel のみ |
| Tunnel だけで API を期待する | LAN API または Django 用 ephemeral tunnel |
| Expo Go を本線にする | わせわせ Dev |
| Simulator で Push | 実機 Dev Client |

---

## 4. 関連

- Push: [`RN_PUSH.md`](./RN_PUSH.md)
- Dev Build: [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md)
- Gap: [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md)
