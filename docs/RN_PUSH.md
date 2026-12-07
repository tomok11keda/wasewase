# React Native Push（expo-notifications）

基準: Formal land 後 + push PR。Capacitor 本番（`com.wasewase.app` / Firebase Messaging）は**別バイナリ**のため非破壊。

## 契約（既存 Django のみ）

| 操作 | API | Body |
|------|-----|------|
| 登録 | `POST /api/push-token/` | `{ "token": "<FCM>", "platform": "ios"\|"android" }` |
| 解除 | `DELETE /api/push-token/` | `{ "token": "<FCM>" }` |

- Bearer JWT allowlist 済み（`NativeBearerCsrfExemptMiddleware`）
- モデル: `DevicePushToken`（**FCM 専用**。生 APNs hex は `400 apns_token_not_supported`）
- 送信: `app.push_services` → firebase-admin FCM。`data.link` に Capacitor 風パス（例 `/app/posts/1`）

**新規送信 API や Expo Push Service は追加しない。**

## クライアント挙動

1. ログイン / セッション復元後に権限リクエスト（コールドスタート即時ではない）
2. `getDevicePushTokenAsync()` でネイティブトークン取得
3. APNs hex / ExpoPushToken は **POST しない**（Django・FCM と不一致）
4. FCM 形トークンのみ登録。同一トークンの再 POST はサーバ側 upsert、クライアントは `lastToken` で重複抑制
5. `addPushTokenListener` でローテーション時に再登録
6. ログアウトで `DELETE`（ベストエフォート）
7. 通知タップ / cold-start response → `data.link` を `resolveDeepLink` → Expo Router

## Development Build が必要な変更

`expo-notifications` はネイティブモジュールです。**既存 Dev Client バイナリには入りません。**

人間が行う（このエージェントは EAS 送信しない）:

1. 本 tip を checkout
2. `cd mobile && npm ci`
3. （任意・iOS FCM 用）`GoogleService-Info.plist` を **`com.wasewase.app.rn`** 用に用意し Firebase iOS SDK を載せる作業は別承認。未設定のままでは iOS は APNs トークンのみ取得 → 登録は `skipped: apns_token_not_supported`
4. `eas build --profile development --platform ios` で **新 Dev Build を作成・インストール**
5. `npm run dev:iphone:client` で LAN API に接続し、権限許可後に `/api/push-token/` 登録を確認

Android は `getDevicePushTokenAsync` が FCM を返すため、google-services 設定後に登録しやすい。iOS は Capacitor と同様 **Firebase 経由の FCM 登録トークン**が必要。

## 実機 APNs / FCM 配送

**未検証。** 本リポジトリの自動化は登録・解除・deep link ルーティングと静的ゲートのみ。  
実配送には: 新 Dev Build、ローカル/テスト Django の `PUSH_NOTIFICATIONS_ENABLED` + Firebase Admin 資格情報、実機の通知許可が必要。

## Capacitor への影響

なし（別 Bundle ID・別クライアント）。SPA `frontend/src/lib/nativePush.ts` と `static/js/capacitor_native.js` は変更しない。
