# iPhone 実機検証パッケージ（Phase 5）

エージェントは実機操作を行いません。以下は**ユーザー向け**手順です。
成功扱いにできるのは、ユーザーがチェックを付けた項目のみです。

Bundle ID: `com.wasewase.app.rn`  
本番 API / 本番 Bundle / Capacitor 置換は禁止。

## 0. 前提

- Phase 5 tip worktree または同等: `cursor/rn-phase5-parity-e87e`
- 開発用 SQLite のみ（本番 DB 禁止）
- 同一 Wi‑Fi（Mac/VM と iPhone）
- Firewall: TCP 8000（Django）/ 8081（Metro）

## 1. 開発 Django 起動

```bash
# tip を明示
export WASE_DJANGO_ROOT=/workspace/.worktrees/rn-phase5   # または rn-p5-a / ローカル tip
export DATABASE_PATH=/tmp/wase-rn-dev.sqlite3              # 使い捨て推奨

# JWT + LAN
./mobile/scripts/run_local_django_for_iphone.sh
# 表示された LAN_IP を控える
```

別ターミナルで合成データ（個人情報なし）:

```bash
cd "$WASE_DJANGO_ROOT"
DATABASE_PATH=/tmp/wase-rn-dev.sqlite3 \
WASE_DEV_SEED_EMAIL='rn-seed@waseda.jp' \
WASE_DEV_SEED_PASSWORD='DevOnlyPass123!' \
WASE_DEV_SEED_POSTS=120 \
python3 scripts/seed_dev_synthetic_data.py
# → SEED_OK / PRIMARY_EMAIL / PASSWORD
```

## 2. Expo 起動（実 API）

```bash
cd mobile
cp -n .env.example .env.local
# .env.local 例:
# EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000
# EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
# EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1

npm ci
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true \
EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false \
EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000 \
npm run start:go
```

画像 multipart / SecureStore 周りの問題が出る場合は Development Build:

```bash
# EAS Development profile のみ（Production Build / OTA 本番公開は禁止）
npx eas build --profile development --platform ios
npm run start:iphone-local
```

## 3. サーバー側スモーク（実機不要）

```bash
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
SMOKE_EMAIL='rn-seed@waseda.jp' \
SMOKE_PASSWORD='DevOnlyPass123!' \
npm run smoke:real-api
# → REAL_API_SMOKE_OK

# 任意: 応答時間プローブ（FPS は測らない）
npm run perf:probe
```

## 4. 実機チェックリスト（ユーザー記入）

### 接続・認証
- [ ] LAN 疎通（DisallowedHost / ATS なし）
- [ ] JWT ログイン
- [ ] アプリ再起動後の SecureStore セッション復元
- [ ] refresh
- [ ] logout
- [ ] 本番ホスト誤設定時に拒否されること

### フィード / 投稿
- [ ] Home 初回表示（体感秒数をメモ: _____ s）— **未測定なら空欄**
- [ ] 画面再訪
- [ ] Feed 100件以上スクロール（seed 利用）
- [ ] 画像付き投稿の表示
- [ ] 画像アップロード（Dev Client 推奨）

### コミュニケーション
- [ ] 1:1 DM 送信・再取得・ページング
- [ ] 長い DM 履歴スクロール
- [ ] Group DM / メッセージリクエスト
- [ ] 通知取得・既読
- [ ] キーボード開閉で入力欄が隠れない

### 学生生活
- [ ] 時間割表示
- [ ] 履修登録 / 解除
- [ ] 授業トーク
- [ ] 授業レビュー

### フリマ / その他
- [ ] 取引チャット
- [ ] 出品作成（実装済みの場合）
- [ ] 組織検索・詳細（実装済みの場合）
- [ ] 設定 / ログアウト
- [ ] ユーザー切替時のキャッシュクリア
- [ ] ネットワーク切断→復帰のエラー表示

### 性能メモ（捏造禁止）
| 項目 | 実測 | メモ |
|------|------|------|
| Home 初回 | 未測定 / ___ ms | |
| Feed スクロール体感 | 未測定 / 滑らか / カクつき | |
| 長 DM | 未測定 | |
| キーボード | 未測定 | |
| 画像表示 | 未測定 | |

## 5. トラブルシュート

| 症状 | 確認 |
|------|------|
| DisallowedHost | `DJANGO_ALLOWED_HOSTS` に LAN IP |
| 接続タイムアウト | 同一 Wi‑Fi / Firewall 8000 |
| 401 連発 | JWT env・時計・refresh |
| 本番に飛びそう | `ALLOW_LIVE_NETWORK` + ホスト allowlist |
| Expo Go で画像失敗 | Dev Client へ |

**実機未確認項目は「実機待ち」と報告すること。**
