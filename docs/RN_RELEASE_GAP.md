# RN release gap review（Formal land 後）

Accuracy basis: release-variant tip — [`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md).  
Agents do not operate physical iPhones; device rows remain open until a human checks them.  
Execution pack: [`AR_P0_DEC16.md`](./AR_P0_DEC16.md).

| Tip | Ref | Notes |
|-----|-----|-------|
| **Current** | release-variants PR | development=.rn · production=`com.wasewase.app` |
| Prior AR-P0 pack | `main` `7f3b9fd` / `1b2107e` | #80 / #79 |
| Prior profiles tip | `0984187` | #78 Phase C merge |
| Prior push land | `d220e24` | #57 release-prep + #58 push + #60 FCM/verify |
| Prior formal land | `dbd2e3e` | L1–L4; migrations `0080→0086` |
| Phase 6 / one-click ancestors | `68b97a9` / `db15159` / `9682645` | Historical |

Cross-links: [`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md) · [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md) · [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_STRATEGY.md`](./RN_RELEASE_STRATEGY.md) · [`RN_LINKED_PROFILES.md`](./RN_LINKED_PROFILES.md) · [`FORMAL_LAND_STACK.md`](./FORMAL_LAND_STACK.md) · [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) · [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md)

---

## Verdicts

| Decision | Verdict | Why |
|----------|---------|-----|
| **(a) RN code on `main`** | **DONE** | #52–#56 + #57/#58/#60 + #75/#76/#78; leaf `0086_alter_user_options`. Feature flags default **OFF**. |
| **(b) App Store RN cutover** (`com.wasewase.app`) | **NO-GO** | No Dev Build soak attested, no push delivery, Bundle ID still `.rn`, Capacitor remains live. |
| **(c) Continue Dev Build validation** | **GO** | Use [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md); soak against **local/test** Django only. Include linked-profile switch soak after B/C. |
| **(d) Render production deploy + migrate** | **HUMAN GATE** | Auto-Deploy OFF; snapshot already taken. Deploy only when ops ready — **not** required to keep validating RN on local API. |
| **(e) 2026-12-16 App Review submit** | **NO-GO** | See [`AR_REVIEW_READINESS.md`](./AR_REVIEW_READINESS.md) — Render native JWT probe failed; device soak / ASC / EAS signing open. |

---

## 2026-12-16 App Review — P0 blockers

Target: WaseWase 2.0 App Store Review 提出（人間ゲート）。コード統合 #75→#76→#78 は完了。以下が提出直前の残ブロッカー。

| ID | Gap | Status on `1b2107e` | Exit criteria | Owner |
|----|-----|---------------------|---------------|-------|
| ~~AR-P0-LP~~ | Linked profiles A/B/C on `main` | **CLOSED** — #75/#76/#78 merge commits | — | — |
| AR-P0-1 | **Real-device Dev Build soak**（含: 2プロフィール切替） | **PLANNED** — [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) §1; device rows empty | Fill §1 checklist on EAS Dev Build `.rn` | Human + Mac |
| AR-P0-2 | **Push delivery (FCM on device)** | **PARTIAL** — A→B→A Django + client sync CI green; **Google Services 未配置**; delivery unproven | Place `.rn` Firebase → Dev Build → §2 receive+tap | Human |
| AR-P0-3 | **SecureStore / profile-session soak** | **PARTIAL** — fence/clear/CI green; device soak open | §3 kill/overnight/401 on Dev Build | Human |
| AR-P0-4 | **Cap ↔ RN compatibility + review packet** | **AUDIT DONE** (compat); ASC packet still open | Bundle ID decision + screenshots + review account — §4/§6 | Human |
| AR-P0-5 | **Bundle ID / EAS / Cap parallel / update path** | **AUDIT DONE** — live Cap kept; RN hard-coded `.rn`; prod EAS live-network OFF | Explicit A/B/C policy in [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) §5 | Human |
| AR-P0-6 | **ASC materials + prod API readiness** | **CHECKLIST READY**; content missing | Fill §6; Render only if review binary needs prod | Human |

**Explicit non-goals until human approval:** production `DATABASE_URL`, Render migrate/deploy, EAS production build, App Store Connect submit.

---

## P0 — blocks App Store cutover（main 統合後も残る）

| ID | Gap | Status on `1b2107e` | Exit criteria |
|----|-----|---------------------|---------------|
| ~~P0-1~~ | Migration land onto `main` | **CLOSED** — `0081→0086` on main | — |
| ~~P0-LP~~ | Linked profiles Phase A/B/C | **CLOSED** — #75 JWT create/switch/delete/withdraw; #76 fence + FCM ownership; #78 add/switch/delete UI | Device profile soak → AR-P0-1/2/3 |
| P0-2 | **Real-device Dev Build soak** | Open — no human checklist filled | Complete [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md) on EAS Dev Build `.rn` |
| P0-3 | **Push delivery (FCM on device)** | Partial — RNFirebase + expo-notifications + `/api/push-token/` + profile rebind on main; **Google Services 未配置**; **device delivery unproven** | Place `.rn` Firebase files → new Dev Build → receive+tap; see [`RN_PUSH.md`](./RN_PUSH.md) |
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
| P1-4 | Settings leftovers | mute / notif prefs still open; **RN account delete/withdraw landed in #78** (SPA cookie path unchanged) |
| P1-5 | Deep links `/app/...` | **Mapper + `+native-intent` landed** on this prep branch; Universal Links / production hosts still FUTURE |
| P1-6 | OTA policy | `updates.enabled=false`; keep dark until cutover plan |
| P1-7 | Dev Client real-API UI validation | Backend smoke exists; UI success needs human |
| P1-8 | Device perf (FPS / long lists) | `perf:probe` wall-clock only |
| P1-9 | Linked-profile UI polish | Avatar URL in switcher, post-switch profile redirect, org-actor switch — deferred (personal profiles in #78 match SPA copy) |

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

1. Mac: 既存または新規 **Development Build**（`.rn`）で [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md) B + linked-profile switch soak
2. 人間: AR-P0-1 / AR-P0-3（旧 P0-2 / P0-4）チェックリスト記入
3. Engineering: Firebase `.rn` 配置 + EAS rebuild（AR-P0-2 / P0-3）— **人間承認後**
4. Parity P1 closeout（edit / settings mute / org / Universal Links）
5. Cutover packet: Bundle ID → `com.wasewase.app`、OTA 方針、Capacitor 並行、段階リリース（P0-5/6, P1-6）— **12/16 提出は人間が決定**

---

## Checklist — Dev Build soak（人間）

Do this on Mac + physical iPhone. Agents cannot check these boxes.

### A. Build & install

- [ ] `main` @ `1b2107e`（AR-P0 pack tip）
- [ ] Bundle ID `com.wasewase.app.rn`
- [ ] Development Build installed（新規 EAS は人間が実施）

### B. Local API

- [ ] `npm run prepare:iphone-db` → `npm run dev:iphone:client`
- [ ] LAN URL / mock off / live network on

### C–F

Same as prior: auth soak, feature smoke, push (when wired), perf — see [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md).

### Linked profiles（#75/#76/#78）

- [ ] Create second profile → lands on new identity
- [ ] Switch A→B→A: no stale feed/DM; push token rebound
- [ ] Delete sibling vs full withdraw confirmations distinct
- [ ] Mid-switch kill → requires re-login (transition recovery)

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
- Linked profiles #75/#76/#78 on `main`（SPA `/api/v1/me/linked-profiles/*` untouched）

Review date: AR-P0 execution pack on `1b2107e` tip + [`AR_P0_DEC16.md`](./AR_P0_DEC16.md).
