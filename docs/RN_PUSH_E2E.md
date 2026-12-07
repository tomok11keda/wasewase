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
- ログアウト解除は JWT クリア前に `ensurePushUnregister`（Bearer 401 レース対策）。4s Abort/timeout 後も必ずローカル logout 継続
- RNFirebase `onMessage` / `setBackgroundMessageHandler` は未配線。Django は notification+data を送るため OS/expo 表示に依存。data-only は 実機未検証
- `aps-environment` は development 固定（Store 切替時に要変更）

## 安全な配送プローブ（隔離 SQLite）

```bash
# 1) 資格情報の有無だけ確認（秘密は出さない）
python3 scripts/doctor_push_dev.py

# 2) 隔離 DB + トークン登録済みのあと dry-run
unset DATABASE_URL
export DJANGO_DEBUG=1
export DATABASE_PATH=.data/iphone-dev.sqlite3
export PUSH_NOTIFICATIONS_ENABLED=1
export FIREBASE_CREDENTIALS_PATH=/absolute/path/to/sa.json   # git 外
python manage.py send_dev_push_probe --email demo@waseda.jp

# 3) 実送信（allowlist: demo@ / rn-buddy1@ のみ）
python manage.py send_dev_push_probe --email demo@waseda.jp --send
```

拒否条件: `DEBUG=False` / `DATABASE_URL` / Render hostname / allowlist 外メール。  
ログは token 先頭 8 文字のみ。

## Mac 1 コマンド（トンネル + ALLOWED_HOSTS）

Campus Wi-Fi 等で LAN 不通のとき:

```bash
cd mobile
WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once
```

挙動:

1. 隔離 SQLite Django 起動（JWT ON）
2. `cloudflared` Quick Tunnel → `127.0.0.1:8000`
3. URL を `mobile/.env.local` の `EXPO_PUBLIC_API_BASE_URL` に書込
4. `WASE_DEV_TUNNEL_HOSTS=1` → DEBUG のみ `.trycloudflare.com` 等を ALLOWED_HOSTS に追加（`*` は本番禁止のまま）
5. Expo Dev Client（Metro tunnel 任意）
6. Ctrl-C / 終了で Django + cloudflared を trap 停止（`npm run stop:iphone:dev` でも可）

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
