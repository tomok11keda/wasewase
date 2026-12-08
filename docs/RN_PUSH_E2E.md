# RN Push E2E — 隔離検証ゲート

基準コミット想定: `main` 統合後。**実機で未確認の項目を成功と書かない。**

## 監査サマリ（コードパス）

| 項目 | 実装 | 実機 |
|------|------|------|
| iOS 通知権限 | `expo-notifications` `requestPermissionsAsync` | 実機未検証 |
| FCM トークン取得 | RNFirebase `getToken`（APNs→FCM） | 実機未検証 |
| Django 登録 | `POST /api/push-token/` + JWT Bearer | API 自動テストあり / 実機未検証 |
| ログアウト解除 | `ensurePushUnregister` → `DELETE` | API 自動テストあり / 実機未検証 |
| foreground 表示 | `setNotificationHandler` | 実機未検証 |
| background 表示 | システム通知（notification payload） | 実機未検証 |
| terminated 受信 | APNs + cold-start `getLastNotificationResponseAsync` | 実機未検証 |
| タップ遷移 | `data.link` → `resolveDeepLink` → Router | ルーティング単体あり / 実機未検証 |
| Cap 互換 | 同一 API・FCM のみ・別 Bundle ID | 契約維持（コード） |
| Firebase Admin | `app.push_services.get_firebase_app` | 資格情報依存 |

**トークン:** FCM registration token のみ。Expo Push Token / 生 APNs hex はクライアント拒否 + サーバ `apns_token_not_supported`。

**Bundle ID:** `com.wasewase.app.rn`（Cap `com.wasewase.app` と分離）。

**既知ギャップ（コード）:**
- ログアウト解除は `logoutSession` / `clearTokens` より前に `ensurePushUnregister`（Capacitor と同様）。登録トークンは SecureStore にも保持し、DELETE が FCM `getToken` 再取得に依存しない。4s Abort 後もローカル logout 継続
- RNFirebase `onMessage` / `setBackgroundMessageHandler` は未配線。Django は notification+data を送るため OS/expo 表示に依存。data-only は 実機未検証
- `aps-environment` は development 固定（Store 切替時に要変更）

## 安全な配送プローブ（隔離 SQLite）

doctor / probe は **同じ隔離 DB** を見る（`DATABASE_PATH` または許可された sqlite `DATABASE_URL`）。

```bash
# 1) 資格情報の有無だけ確認（秘密は出さない）
python3 scripts/doctor_push_dev.py

# 2) 隔離 DB + トークン登録済みのあと dry-run
export DJANGO_DEBUG=1
# どちらか一方（同一ファイルを指すこと）:
export DATABASE_PATH=.data/iphone-dev.sqlite3
# または: export DATABASE_URL=sqlite:///$PWD/.data/iphone-dev.sqlite3
export PUSH_NOTIFICATIONS_ENABLED=1
export FIREBASE_CREDENTIALS_PATH=/absolute/path/to/sa.json   # git 外
python manage.py send_dev_push_probe --email demo@waseda.jp

# 3) 実送信（allowlist: demo@ / rn-buddy1@ のみ）
python manage.py send_dev_push_probe --email demo@waseda.jp --send
```

拒否条件: `DEBUG=False` / PostgreSQL・本番っぽい DB / `.data/iphone-dev*.sqlite3` 以外の sqlite / Render hostname / allowlist 外メール。  
許可: `DATABASE_PATH=…/.data/iphone-dev.sqlite3` または `DATABASE_URL=sqlite:///…/.data/iphone-dev.sqlite3`。  
ログは token 先頭 8 文字のみ。

## Mac 最短（実配送準備 + トンネル）

```bash
# 0) 既存 Admin JSON を git 外に置く（新規キーは既存が無いときだけ）
export FIREBASE_CREDENTIALS_PATH=$HOME/.secrets/wasewase-firebase-admin.json
export PUSH_NOTIFICATIONS_ENABLED=1

cd mobile
# 1) doctor → 隔離 Django + API/Metro tunnel → Dev Client
#    （公開 URL が Django に届くまで Expo は起動しない。502 は失敗）
WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:push:delivery
# 502 / 古い Tunnel URL のときだけ:
# npm run stop:iphone:dev && unset WASE_API_PUBLIC_BASE && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:push:delivery
```

別ターミナル（同じ資格情報・同じ `.data/iphone-dev.sqlite3`）:

```bash
cd <repo>
export DJANGO_DEBUG=1
export DATABASE_PATH=$PWD/.data/iphone-dev.sqlite3
# あるいは同一ファイルを DATABASE_URL=sqlite:///$PWD/.data/iphone-dev.sqlite3 で指定
export PUSH_NOTIFICATIONS_ENABLED=1
export FIREBASE_CREDENTIALS_PATH=$HOME/.secrets/wasewase-firebase-admin.json
npm run doctor:push
# iPhone が登録したあと:
npm run probe:push          # dry-run
npm run probe:push:send     # 1 通だけ FCM
```

`verify:push:delivery` の中身:

1. 本番 API/DB 拒否 + doctor
2. 隔離 SQLite Django 起動（JWT ON）+ Firebase env を渡す
3. `WASE_START_API_TUNNEL=1` なら cloudflared → `.env.local` 同期
4. `WASE_DEV_TUNNEL_HOSTS=1` → DEBUG のみ `.trycloudflare.com` 等（本番 `*` 禁止）
5. Expo Dev Client
6. Ctrl-C / `npm run stop:iphone:dev` で Django + cloudflared 停止

本番 `wasewase.onrender.com` / `wasewase.com` は API base として拒否。

## iPhone 操作チェックリスト

1. わせわせ Dev を開き隔離 API にログイン（`demo@waseda.jp`）
2. 通知許可ダイアログで許可
3. DevDiagnostics / サーバ側 `DevicePushToken` で登録確認（トークン全文は控えない）
4. Mac で `send_dev_push_probe --send`
5. foreground / background / 完全終了後の受信とタップ遷移を確認
6. ログアウト → トークン削除 → 再ログイン再登録
7. 権限拒否・無効トークンはエラーが致命クラッシュしないこと

上記 2–7 は **実機未検証** まで GO にしない。

## 不足しがちな資格情報

| 項目 | 用途 |
|------|------|
| `GoogleService-Info.plist`（`com.wasewase.app.rn`） | Dev Build 内 FCM |
| Firebase 開発用 APNs 認証キー（既存を優先） | FCM→APNs |
| Admin `FIREBASE_CREDENTIALS_PATH` / `_JSON` | Django 送信 |
| `PUSH_NOTIFICATIONS_ENABLED=1` | 送信ゲート |

新しい APNs / サービスアカウントを無闇に作らない。既存をパス指定する。

## GO / NO-GO

**現時点: NO-GO（配送）。** 登録・解除 API とクライアント配線の自動ゲートはグリーンを目指す。実機 E2E（権限→FCM→登録→FCM送信→受信→タップ→解除）完了後に配送 GO を再判定する。
