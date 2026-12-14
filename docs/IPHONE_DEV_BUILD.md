# iPhone Development Build（Expo Dev Client）

App Store の Capacitor アプリ（`com.wasewase.app`）とは**別アプリ**として  
RN 開発ビルド（`com.wasewase.app.rn` / 表示名「わせわせ Dev」）を入れるための手順です。

Store 更新用の production variant（`com.wasewase.app`）は  
[`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md) を参照。**この文書の手順は development のみ。**

Cloud Agent / この VM では **iPhone へのインストールはできません**。  
以下はすべて **ユーザーの Mac** で実行する作業です。

---

## なぜ Expo Go の QR / Safari で詰まったか

| 原因 | 何が起きたか | Dev Client で改善するか |
|------|--------------|-------------------------|
| **LAN / API 到達** | 電話が Mac の Django（`http://192.168.x.x:8000`）に届かない | **いいえ** — 同じ Wi‑Fi + LAN IP が依然必要 |
| **ATS** | Expo Go は Bundle ID / ATS を完全制御できない。LAN HTTP は OS・端末次第 | **はい** — `.rn` ビルドは `NSAllowsLocalNetworking` を持つ |
| **Tunnel ≠ API** | `expo start --tunnel` は Metro だけ届く。Django はトンネルに乗らない | 同じ罠。**必ず LAN** で Metro と API の両方 |
| **Browse gate 401** | 本番/別プロセスの Django が `/api/v1/native/*` を遮断 | Dev Client では解消しない。ローカル sqlite + JWT + gate off を使う |
| **SecureStore / 画像** | Expo Go 制限で multipart・永続化が不安定 | **はい** — Dev Client が本線 |

**要点:** Dev Client は「別アプリとしてインストールできる」「ATS / ネイティブ API を使える」が利点。  
それでも **Metro と Django の両方に、同じ Wi‑Fi から届く必要がある**。

---

## 前提（STOP — ユーザー作業）

1. **Apple Developer** アカウント（個人 or 組織）
2. **EAS CLI** ログイン済み（`eas login`）
3. この Expo プロジェクトが EAS に紐づいている（`eas project:info` で確認可）
4. Bundle ID **`com.wasewase.app.rn`** 用の provisioning（EAS が interactive に作成可）
5. 実機の **UDID** を development プロファイルに登録
6. Mac と iPhone が **同じ Wi‑Fi**（ゲスト分離・AP isolation なし）

---

## STOP / USER ACTION — ビルド〜インストール（エージェントは実行しない）

以下は **ユーザーが Mac で**実行してください。エージェントは `eas build` / Apple ログイン / 提出を行いません。

```bash
# 1. EAS + Apple
eas login
# Apple credentials は EAS の対話プロンプトに従って登録

# 2. 実機 UDID 登録（初回 / 端末追加時）
eas device:create
# または Apple Developer → Devices で UDID を登録済みならスキップ可

# 3. Development Build（実機向け・simulator:false）
cd mobile
eas build --profile development --platform ios
# → developmentClient: true / distribution: internal / iOS device

# 4. インストール
# ビルド完了ページの QR、または内部配布リンク / TestFlight internal から
# 「わせわせ Dev」としてインストール（App Store の「わせわせ」とは並立）

# 5. Metro（Dev Client）
# 別ターミナルで Django + .env.local を用意してから:
cd /path/to/wasewase
npm run prepare:iphone-db          # または one-click 系
npm run dev:iphone:client          # Django seed + expo start --dev-client --lan
# 既に Django と .env.local がある場合:
cd mobile && npm run start:iphone-local
```

`mobile/.env.local`（`prepare:iphone-db` / `dev:iphone:client` が生成）の要点:

```
EXPO_PUBLIC_API_BASE_URL=http://<MacのLAN_IP>:8000
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
```

本番ホスト（`wasewase.onrender.com` 等）はクライアント allowlist が拒否します。

---

## EAS Build 注意（OTA なし）

Development Build は **EAS Update / OTA を使いません**。

- `eas.json` の `build.*.channel` は **置かない**（channel があると `expo-updates` と `updates.url` が必須になり、dynamic `app.config.ts` では EAS の自動追記に失敗する）
- `app.config.ts` は `updates.enabled: false`、`extra.eas.projectId` に  
  `3367bca4-a9ea-4131-8598-6a92bc6d2b62` を固定（env で上書き可）
- `expo-updates` を依存に入れない（EAS が自動追加したら `npm uninstall expo-updates` で戻す）
- `ITSAppUsesNonExemptEncryption: false`（標準 TLS のみ・輸出コンプライアンス質問スキップ）
- **`expo-dev-client` は SDK 58 系の `~58.0.x` を使う**（古い `~6.0.x` は RN 0.88 で削除された `RCTCxxBridge` を参照し Xcode が落ちる）
- `version` は数値のみ（`2.0.0`）。`2.0.0-dev` は Apple の CFBundleShortVersionString 非準拠
- **Firebase:** 設定ファイルは Git に入れない。repo-root `.easignore` が `GoogleService-Info.plist` / `google-services.json` だけを EAS アーカイブへ再含有する。代替は EAS file env（`GOOGLE_SERVICES_PLIST` / `GOOGLE_SERVICES_JSON`）。詳細は [`mobile/config/firebase/README.md`](../mobile/config/firebase/README.md)。

```bash
cd mobile
# もし expo-updates が誤って入っていたら:
npm uninstall expo-updates
# Firebase がアーカイブに載るか確認（中身は出さない・ビルドは送らない）
npm run verify:eas-firebase-archive
# 設定確認
npx expo config --type public
eas build --profile development --platform ios --non-interactive
```

（`--non-interactive` は資格情報が揃っている場合。初回は対話でも可。エージェントは送信しない。）

---

## セーフティ

| 禁止 | 理由 |
|------|------|
| Bundle ID `com.wasewase.app` を RN に使う | App Store Capacitor を上書きする |
| 本番 channel へ OTA (`eas update`) | 本番ユーザーに未検証 JS が届く |
| 本番 DB / `DATABASE_URL` を iPhone 開発スクリプトに渡す | スクリプトが拒否する設計 |
| Cloud Agent 上だけで「実機完了」と主張する | 電話から VM の LAN に届かない |

Production EAS プロファイルは `EXPO_PUBLIC_ALLOW_LIVE_NETWORK=false` を維持。  
RN の本番 cutover（元 Bundle ID・本番 API）は **別承認・別作業**です。

---

## Deep link / Push（現状とギャップ）

- **Scheme:** `wasewase-dev://` — 設定済み
- **Associated Domains（Universal Links）:** 未設定（FUTURE）。Capacitor が本番 deep link を維持
- **Push (`expo-notifications`):** 導入済み。詳細は [`RN_PUSH.md`](./RN_PUSH.md)。**ネイティブ変更のため Dev Build の再ビルドが必要**（エージェントは EAS 送信しない）。iOS で Django FCM に載せるには `.rn` 用 Firebase 設定が別途必要。APNs 実配送は未検証。

---

## 検証（リポジトリ内・エージェント可）

```bash
cd mobile
npm test                          # verify_dev_build.mjs を含む
npm run typecheck
```

実機インストール・EAS ビルド・Apple ログインは **ユーザー専用**です。

---

## 関連ドキュメント

- [IPHONE_ONECLICK.md](./IPHONE_ONECLICK.md) — Expo Go ワンコマンド（疎通用・本線は Dev Build）
- [IPHONE_DEVICE_VALIDATION.md](./IPHONE_DEVICE_VALIDATION.md) — 実機チェックリスト
- [IPHONE_REAL_API.md](./IPHONE_REAL_API.md) — 実 API フラグ
- [RN_RELEASE_STRATEGY.md](./RN_RELEASE_STRATEGY.md) — Capacitor → RN cutover
