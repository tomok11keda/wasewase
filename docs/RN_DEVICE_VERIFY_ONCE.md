# iPhone 実機検証 — ワンショット手順

目的: **コマンド連打なし**で、1 回の Development Build で主要タブ + Push 登録を検証する。

Agents は EAS 送信・実機操作をしない。以下は **Mac + 実機** の人間作業。

基準 tip: `main` @ `50b0941`（typed routes #62 land 後）

---

## ユーザーが行う操作（最大 3 ステップ）

1. **Firebase 配置** — `com.wasewase.app.rn` 用に  
   `mobile/config/firebase/GoogleService-Info.plist` と  
   `mobile/config/firebase/google-services.json` を置く（Git には入れない）。  
   APNs Auth Key を Firebase iOS アプリにリンクする。  
   その後アーカイブに載ることを確認（中身は表示しない）:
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
   **要件:** Xcode **≥ 26.2**（RNFirebase v27 / firebase-ios-sdk 13.x）、実機のみ（Simulator では APNs 不可）。
3. **日常検証 1 コマンド**（同一 Wi‑Fi の Mac）  
   ```bash
   npm run verify:iphone:once
   ```  
   iPhone: `demo@waseda.jp` / `demo-pass-123` → 下のチェックリスト。

---

## 0. 前提メモ（ステップ 1–2 の詳細）

- Bundle / package は **`com.wasewase.app.rn`**（本番 Capacitor `com.wasewase.app` と分離）
- `app.config.ts` は Google Services があるときだけ `googleServicesFile` を載せる（CI はシークレット無し）
- `expo-build-properties` → `ios.useFrameworks: 'dynamic'`（RNFirebase v27 SPM 必須・公式どおり）
- iOS FCM: `registerDeviceForRemoteMessages` → `getToken()`（`fcmToken.ts`）
- Capacitor 本番は変更しない

これ以降の日常検証は **ステップ 3 だけ**。

---

## 1. `verify:iphone:once` がやること

```bash
npm run verify:iphone:once
```

- 開発 SQLite 準備 + migrate + demo ユーザー
- Django `0.0.0.0:8000`（JWT ON / Browse gate OFF）
- `mobile/.env.local` に LAN API を書く
- Metro Dev Client（LAN）起動
- Firebase ファイルが無い場合は **WARN のみ**（登録スキップ想定）

止める: Terminal で Ctrl+C（子プロセス掃除）

---

## 2. 1回の Build で見るチェックリスト

| # | 項目 | 結果 |
|---|------|------|
| 1 | ログイン / ログアウト / 再起動後セッション（SecureStore） | |
| 2 | タブ: ホーム → 見つける → 時間割 → 授業 → フリマ | |
| 3 | DM / 通知一覧 / プロフィール（設定） | |
| 4 | ログイン後に通知許可 → Push 登録（Dev Diagnostics またはサーバ `DevicePushToken`） | |
| 5 | ログアウトでトークン解除 | |
| 6 | （任意）テスト Push 受信 → タップで画面遷移 | |

Push **配送**はローカル Django に Firebase Admin 資格情報と `PUSH_NOTIFICATIONS_ENABLED=1` が必要。未設定なら **登録まで**を成功、配送は「未実施」と記す。  
**実機未検証を成功扱いしない。**

---

## 3. やってはいけないこと

| 禁止 | 代わり |
|------|--------|
| Simulator.app を探す | 実機 Dev Client |
| Expo Go を本線にする | わせわせ Dev |
| Tunnel だけで API を期待する | 同一 Wi‑Fi + LAN |
| `expo start --web` で Push を検証 | ネイティブのみ |
| 本番 Render / 本番 Bundle ID | ローカル Django + `.rn` |

---

## 4. 関連

- Push 契約: [`RN_PUSH.md`](./RN_PUSH.md)
- 最小確認の優先順位: [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md)
- Dev Build 詳細: [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md)
- Gap: [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md)
