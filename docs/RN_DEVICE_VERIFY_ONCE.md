# iPhone 実機検証 — ワンショット手順

目的: **コマンド連打なし**で、1 回の Development Build で主要タブ + Push 登録を検証する。

Agents は EAS 送信・実機操作をしない。以下は **Mac + 実機** の人間作業。

---

## 0. 前提（初回だけ）

1. 本 tip（FCM + one-shot verify）を checkout（少なくとも #58 push 実装の上）
2. Firebase Console で **`com.wasewase.app.rn`** 用 iOS/Android アプリを用意  
   （本番 Capacitor `com.wasewase.app` と**別アプリ**推奨）
3. ダウンロードしたファイルを置く:
   - `mobile/config/firebase/GoogleService-Info.plist`
   - `mobile/config/firebase/google-services.json`
4. Apple Developer: Push 用 App ID / キーを Firebase にリンク（APNs key）
5. **一度だけ** Dev Build:
   ```bash
   cd mobile && npm ci
   eas login
   eas device:create   # 未登録端末のみ
   eas build --profile development --platform ios
   ```
6. ビルドを実機にインストール（「わせわせ Dev」）

これ以降の日常検証は **§1 の1コマンド**だけ。

---

## 1. 毎日の検証（最短）

Mac（iPhone と同じ Wi‑Fi）でリポジトリルートから:

```bash
npm run verify:iphone:once
```

これだけで:

- 開発 SQLite 準備 + migrate + demo ユーザー
- Django `0.0.0.0:8000`（JWT ON / Browse gate OFF）
- `mobile/.env.local` に LAN API を書く
- Metro Dev Client（LAN）起動

iPhone:

1. 「わせわせ Dev」を開く（Expo Go ではない）
2. ログイン: `demo@waseda.jp` / `demo-pass-123`
3. 下のチェックリストを埋める

止める: Terminal で Ctrl+C（スクリプトが子プロセスを掃除）

---

## 2. 1回の Build で見るチェックリスト

| # | 項目 | 結果 |
|---|------|------|
| 1 | ログイン / ログアウト / 再起動後セッション（SecureStore） | |
| 2 | タブ: ホーム → 見つける → 時間割 → 授業 → フリマ | |
| 3 | DM / 通知一覧 / プロフィール（設定） | |
| 4 | ログイン後に通知許可 → Push 登録（Dev Diagnostics またはサーバ DevicePushToken） | |
| 5 | ログアウトでトークン解除 | |
| 6 | （任意）テスト Push 受信 → タップで画面遷移 | |

Push 配送（§6）はローカル Django に Firebase Admin 資格情報と `PUSH_NOTIFICATIONS_ENABLED=1` が必要。未設定なら **登録まで**を成功、配送は「未実施」と記す。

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
