# React Native — 最小確認手順（推奨）

目的: Simulator.app 探索や Web レイアウト調整に時間を溶かさず、**最短で RN を触る**。

基準 tip: `main` @ `dbd2e3e`（Formal L1–L4 統合後）

---

## いま使える確認レベル

| 優先 | 方法 | できること | できないこと |
|------|------|------------|--------------|
| **1（必須・自動化）** | `cd mobile && npm ci && npm test && npm run typecheck` | 契約・配線・DAG 連動の静的ゲート | UI 見た目・実機通信 |
| **2（推奨・Mac）** | 既存 **EAS Development Build** + `npm run dev:iphone:client` | 実 API・SecureStore・画像・LAN 通信 | 本ドキュメント単体では Build 新規作成しない |
| **3（補助）** | `npm run start:go`（Expo Go・**mock**） | 画面遷移の粗い確認 | SecureStore / multipart / ATS 本番相当 |
| **避ける** | `expo start --web` を本線にする | 軽いレイアウト smoke のみ | 本番品質・認証永続・タブ/アイコン完全一致 |

Web は **補助 preview** です。スタイルはブランド canvas に寄せましたが、**実機未検証を検証済みとみなさない**こと。

---

## A. エージェント / CI と同じゲート（今すぐ）

```bash
cd mobile
npm ci
npm test
npm run typecheck
```

任意（Django がローカルで動いているとき）:

```bash
npm run smoke:real-api
npm run perf:probe
```

---

## B. 実機（最短・1コマンド）

**推奨ドキュメント:** [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md)

**前提:** iPhone に「わせわせ Dev」(`com.wasewase.app.rn`) が既に入っている（FCM 検証なら Google Services 入りの再ビルド）。  
**禁止:** 本番 Render / 本番 DB / `com.wasewase.app` / エージェントからの EAS 送信。

Mac（iPhone と同じ Wi‑Fi）ルートから **1 コマンド**:

```bash
npm run verify:iphone:once
```

（DB 準備 + Django LAN + Metro Dev Client。止めるのは Ctrl+C のみ。）

iPhone: 「わせわせ Dev」を開き → `demo@waseda.jp` / `demo-pass-123`。

詳細・トラブル表: [`IPHONE_ONECLICK.md`](./IPHONE_ONECLICK.md) · [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md) · [`RN_PUSH.md`](./RN_PUSH.md)

### Mac でつまずきやすい点（再発防止）

| 症状 | やらないこと | やること |
|------|--------------|----------|
| `Simulator.app` が見つからない | Xcode のパスを何時間も掘る | **実機 Dev Client** を使う（シミュレータ必須ではない） |
| Dev Build 通信エラー | Tunnel だけ頼る | **同一 Wi‑Fi + LAN**。`EXPO_PUBLIC_API_BASE_URL=http://<MacのLAN_IP>:8000` |
| Web の見た目が崩れる | Web を本線に固定する | mock Go か Dev Client。Web は補助のみ |
| Expo Go で画像/SecureStore 失敗 | Go で本検証を続ける | Dev Client |

---

## C. Dev Build がまだ無いとき（人間・別セッション）

新規 `eas build --profile development` は **このエージェント作業範囲外**（送信禁止ポリシー）。  
人間が Mac で [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md) の `eas login` → `eas device:create` → build → インストールを一度だけ行えば、以降は上記 B が最短になる。

---

## D. 実機はこれだけ（Push 含む）

[`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md) → 初回だけ Firebase 配置 + Dev Build、以降は:

```bash
npm run verify:iphone:once
```

EAS Build 送信・実配送成功は人間作業。未検証を成功扱いしない。

## E. チェックリスト（実機で埋める欄）

人間記入: [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md) / [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md)  
リリース残: [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md)
