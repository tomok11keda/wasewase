# React Native Push（FCM + expo-notifications）

基準: Formal land 後。Capacitor 本番（`com.wasewase.app`）は**別バイナリ**のため非破壊。

## 最終決定：配送方式

| 項目 | 決定 |
|------|------|
| **サーバ送信** | 既存 Django `app.push_services` → **firebase-admin FCM**（変更なし） |
| **登録 API** | 既存 `POST/DELETE /api/push-token/`（変更なし） |
| **保存トークン** | **FCM registration token のみ**（生 APNs hex / Expo Push Token は拒否） |
| **iOS 取得** | `@react-native-firebase/messaging` `getToken()`（APNs→FCM マップ） |
| **Android 取得** | RNFirebase `getToken()` 優先。なければ `expo-notifications` device token（FCM） |
| **権限・表示・タップ** | `expo-notifications`（Expo 推奨どおり権限はこちら） |
| **使わない** | Expo Push Service / `getExpoPushTokenAsync` / 生 APNs を Django に送る経路 |

### トークン種別の扱い

| 種別 | 取得 API | Django | 本アプリ |
|------|----------|--------|----------|
| Expo Push Token | `getExpoPushTokenAsync` | 非対応（FCM 送信不可） | **使わない** |
| APNs Device Token | `getDevicePushTokenAsync` (iOS, no Firebase) | `400 apns_token_not_supported` | **POST しない** |
| FCM Registration Token | RNFirebase `getToken` / Android device token | **受付・配送** | **これだけ登録** |

iOS/Android とも最終配送は FCM（iOS は FCM が APNs にブリッジ）。Capacitor と同じサーバ契約。

## 契約（既存 Django のみ）

| 操作 | API | Body |
|------|-----|------|
| 登録 | `POST /api/push-token/` | `{ "token": "<FCM>", "platform": "ios"\|"android" }` |
| 解除 | `DELETE /api/push-token/` | `{ "token": "<FCM>" }` |

`data.link`（例 `/app/posts/1`）→ RN は `resolveDeepLink` → Expo Router。

## クライアント挙動

1. ログイン後に `expo-notifications` で権限リクエスト
2. RNFirebase で FCM トークン取得（Google Services がある Dev Build）
3. 失敗時のみ expo device token にフォールバック（iOS APNs は skip）
4. FCM 形のみ POST。重複はクライアント `lastToken` + SecureStore 永続 + サーバ upsert
5. `onTokenRefresh` / push token listener で再登録
6. ログアウトでは **先に** `DELETE /api/push-token/`（JWT 有効なうち）、その後 `logoutSession` → `clearTokens`（失敗してもログアウト継続）
7. タップ / cold-start → Router

## Development Build

ネイティブ依存: `expo-notifications` + `@react-native-firebase/app` + `messaging` ^27 + `expo-build-properties` (`useFrameworks: 'dynamic'`)。

公式照合（RNFirebase v27 / Expo 58）:

- Firebase Apple SDK は **SPM のみ** → iOS は **`useFrameworks: 'dynamic'` 必須**（static / `disableSPM` 不可）
- Expo 側は `expo-build-properties` で設定（本リポ `app.config.ts` と一致）
- 実機ビルド環境: Xcode **≥ 26.2**（firebase-ios-sdk 13.x）
- iOS FCM: `registerDeviceForRemoteMessages` → `getToken()`（APNs→FCM）。Simulator では実 APNs 不可

**現状ギャップ:** リポジトリには Firebase 設定を **コミットしない**（`.gitignore` 維持）。Mac 上に配置したファイルは repo-root **`.easignore`** の末尾 `!` ルールで EAS アーカイブへ載る。無いビルドでは iOS FCM 登録はスキップ。ネイティブビルド成功は未実施のため主張しない。

1. Firebase ファイルを `mobile/config/firebase/` に配置（Bundle ID `com.wasewase.app.rn`）+ APNs key を Firebase にリンク  
   （代替: EAS file env `GOOGLE_SERVICES_PLIST` / `GOOGLE_SERVICES_JSON`）
2. アーカイブ確認（秘密の中身は出さない）: `cd mobile && npm run verify:eas-firebase-archive`
3. 人間が `eas build --profile development --platform ios`（エージェントは送信しない）
4. 日常検証: `npm run verify:iphone:once`（[`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md)）

`googleServicesFile` はローカルファイルまたは EAS file env があるときだけ `app.config.ts` に載る（CI はシークレット無しで通る）。

## 実機配送

**未検証（成功扱いしない）。** 登録・ルーティングの自動化のみグリーン。  
配送には: 新 Dev Build、端末許可、ローカル/テスト Django の `PUSH_NOTIFICATIONS_ENABLED` + Firebase Admin 資格情報。

隔離 E2E 手順・監査表・Mac 1 コマンドトンネル: [`RN_PUSH_E2E.md`](./RN_PUSH_E2E.md)

```bash
python3 scripts/doctor_push_dev.py
# after iPhone registered FCM on disposable sqlite:
python manage.py send_dev_push_probe --email demo@waseda.jp          # dry-run
python manage.py send_dev_push_probe --email demo@waseda.jp --send   # FCM once
```

## Capacitor への影響

なし。別 Bundle ID。SPA / `capacitor_native.js` 未変更。
