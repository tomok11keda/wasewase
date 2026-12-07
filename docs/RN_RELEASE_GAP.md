# RN release gap review（Formal land 後）

Accuracy basis: **`main` @ `dbd2e3e`**（PR #52/#53/#55/#56 merge commit 統合済み）。  
Agents do not operate physical iPhones; device rows remain open until a human checks them.

| Tip | Ref | Notes |
|-----|-----|-------|
| **Current** | `main` `dbd2e3e` | Formal L1–L4 on main; migrations `0080→0086` |
| Prior RN tip | `37fd9cf` | Pre-integration parity tip (historical) |
| Phase 6 / one-click ancestors | `68b97a9` / `db15159` / `9682645` | Historical |

Cross-links: [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md) · [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_STRATEGY.md`](./RN_RELEASE_STRATEGY.md) · [`FORMAL_LAND_STACK.md`](./FORMAL_LAND_STACK.md) · [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) · [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md)

---

## Verdicts

| Decision | Verdict | Why |
|----------|---------|-----|
| **(a) RN code on `main`** | **DONE** | #52–#56 merged; leaf `0086_alter_user_options`. Feature flags default **OFF**. |
| **(b) App Store RN cutover** (`com.wasewase.app`) | **NO-GO** | No Dev Build soak attested, no push delivery, Bundle ID still `.rn`, Capacitor remains live. |
| **(c) Continue Dev Build validation** | **GO** | Use [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md); soak against **local/test** Django only. |
| **(d) Render production deploy + migrate** | **HUMAN GATE** | Auto-Deploy OFF; snapshot already taken. Deploy only when ops ready — **not** required to keep validating RN on local API. |

---

## P0 — blocks App Store cutover（main 統合後も残る）

| ID | Gap | Status on `dbd2e3e` | Exit criteria |
|----|-----|---------------------|---------------|
| ~~P0-1~~ | Migration land onto `main` | **CLOSED** — `0081→0086` on main | — |
| P0-2 | **Real-device Dev Build soak** | Open — no human checklist filled | Complete [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) on EAS Dev Build `.rn` |
| P0-3 | **Push delivery (FCM on device)** | Partial — RNFirebase messaging + expo-notifications + `/api/push-token/` wired; **device delivery unproven**; needs `.rn` Google Services + new Dev Build | `npm run verify:iphone:once` soak; real push receive; see [`RN_PUSH.md`](./RN_PUSH.md) · [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md) |
| P0-4 | **SecureStore refresh soak (real sessions)** | Open — code+CI only | Kill/relaunch, rotation, overnight, 401 recovery on Dev Build |
| P0-5 | **Bundle ID cutover** | Open — ship under `.rn` only | Rebuild deliberately as `com.wasewase.app` after approval |
| P0-6 | **Rollback / Capacitor stays live** | Open as ops plan | Phased release; JWT flag off preferred; keep Capacitor installable |

---

## P1 — pre-cutover readiness

| ID | Gap | Notes |
|----|-----|-------|
| P1-1 | OfficialClass student UI flag | Schema+API on main; `WASE_OFFICIAL_CLASS_STUDENT_UI` default False — enable only after Cap/RN QA |
| P1-2 | Flea edit API | Create/delete done; edit endpoint absent |
| P1-3 | Org admin / follow | Member surfaces done; admin/follow incomplete |
| P1-4 | Settings leftovers | mute / notif prefs / account-delete API |
| P1-5 | Deep links `/app/...` | **Mapper + `+native-intent` landed** on this prep branch; Universal Links / production hosts still FUTURE |
| P1-6 | OTA policy | `updates.enabled=false`; keep dark until cutover plan |
| P1-7 | Dev Client real-API UI validation | Backend smoke exists; UI success needs human |
| P1-8 | Device perf (FPS / long lists) | `perf:probe` wall-clock only |

---

## P2 — deferred

| ID | Gap | Notes |
|----|-----|-------|
| P2-1 | Coupons tab | `couponsEnabled=false` |
| P2-2 | Discover flea IA move | Keep フリマ tab |
| P2-3 | Polish | DM share cards, in-room invite, rich notif links, etc. |
| P2-4 | Expo web as first-class client | Web is auxiliary preview only |

---

## Bundle ID / live surface policy

| Surface | Bundle / host | Status |
|---------|---------------|--------|
| App Store (live) | Capacitor `com.wasewase.app` | **Keep** |
| RN development | `com.wasewase.app.rn` | Default |
| Production API | Render | **Do not** point RN soak here |
| Feature flags | Sponsor / JWT / OfficialClass | Default **OFF** on main |

---

## Render deploy timing（推奨）

1. **RN 実機 soak はローカル Django で完結可能** — Render デプロイを待たない。
2. Render へ出すタイミング: フラグ **OFF** のまま schema `0081–0086` を載せる必要があるときのみ（人間承認 + 既存 Export からの復元手順確認後）。
3. JWT / OfficialClass / Sponsor を本番で有効化するのは **別ゲート**（soak・監視・ロールバック手順後）。

---

## App Store 公開までの最短残作業

1. Mac: 既存または新規 **Development Build**（`.rn`）で [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md) B
2. 人間: P0-2 / P0-4 チェックリスト記入
3. Engineering: `expo-notifications` + EAS rebuild（P0-3）— **別 PR・Build 承認後**
4. Parity P1 closeout（edit / settings / org / Universal Links）
5. Cutover packet: Bundle ID → `com.wasewase.app`、OTA 方針、Capacitor 並行、段階リリース（P0-5/6, P1-6）

---

## Checklist — Dev Build soak（人間）

Do this on Mac + physical iPhone. Agents cannot check these boxes.

### A. Build & install

- [ ] `main` @ `dbd2e3e`（または本 prep PR マージ後 tip）
- [ ] Bundle ID `com.wasewase.app.rn`
- [ ] Development Build installed（新規 EAS は人間が実施）

### B. Local API

- [ ] `npm run prepare:iphone-db` → `npm run dev:iphone:client`
- [ ] LAN URL / mock off / live network on

### C–F

Same as prior: auth soak, feature smoke, push (when wired), perf — see [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md).

### Explicit non-goals

- [ ] No production `DATABASE_URL` / Render migrate from soak machine
- [ ] No EAS Update to production
- [ ] No App Store submit under `com.wasewase.app` from soak

---

## Already green（再議論しない）

- Formal land #52–#56 on `main`
- Migration DAG linear `0080→0086`
- Core parity matrix student flows **done** (gaps above)
- Bearer allowlist + RN CI + smoke/one-click harness
- Capacitor session path unchanged while JWT flag off

Review date: post-formal-land refresh on `dbd2e3e`.
