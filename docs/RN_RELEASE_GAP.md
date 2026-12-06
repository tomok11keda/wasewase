# RN release gap review (Phase 6 WS-C → tip refresh)

Accuracy basis: React Native track through **current RN tip** (tabs flea parity + EAS compile fixes), plus parity / migration / release strategy docs.  
Agents do not operate physical iPhones; device rows remain open until a human checks them.

| Tip | Branch | SHA (short) | Notes |
|-----|--------|-------------|-------|
| Current RN tip | `cursor/rn-tabs-flea-parity-e87e` | `37fd9cf` | Includes #45–#47 (EAS + flea 5th tab) |
| Phase 6 tip (**PR #44**) | `cursor/rn-phase6-mainready-e87e` | `68b97a9` | Ancestor; linear DAG 0081–0085 assembled here |
| iPhone one-click (**PR #40**) | `cursor/rn-iphone-oneclick-e87e` | `db15159` | Ancestor |
| Phase 5 product tip (**PR #38**) | `cursor/rn-phase5-parity-e87e` | `9682645` | Ancestor |

Unless a row says otherwise, “tip” below means **`37fd9cf`**.

Cross-links: [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_STRATEGY.md`](./RN_RELEASE_STRATEGY.md) · [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md) · [`MIGRATION_MERGE_PLAN.md`](./MIGRATION_MERGE_PLAN.md) · [`PR_INVENTORY.md`](./PR_INVENTORY.md) · [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) · [`IPHONE_ONECLICK.md`](./IPHONE_ONECLICK.md) · [`IPHONE_REAL_API.md`](./IPHONE_REAL_API.md)

---

## Verdicts

| Decision | Verdict | Why |
|----------|---------|-----|
| **(a) Merge RN tip → `main`** | **NO-GO** | `main` still leaf `0080`. Open PRs collide on `0081` numbering (#8 / #4 / historical JWT). **On the RN tip the DAG is already linearized** (`0081_sponsored_ad` → JWT `0082` → OfficialClass `0083–0085`); the remaining work is ordered land onto `main` + product models for #8/#4. Do not solo-merge #13. See [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md). |
| **(b) App Store RN cutover** (`com.wasewase.app`) | **NO-GO** | All P0 rows open: no Dev Build soak, no push delivery proof, no SecureStore refresh soak for existing users, Capacitor still live by design. |
| **(c) Continue Dev Build validation** | **GO** | Backend smoke / one-click / CI gates exist on tip; next human work is EAS Development Build soak on `com.wasewase.app.rn` against local/test Django only. |

**CONDITIONAL GO** applies only to *planning* the eventual main merge after P0 migration order is executed on disposable DBs and approved — not to merging today.

---

## P0 — blocks any store cutover / main merge

| ID | Gap | Evidence on tip | Exit criteria |
|----|-----|-----------------|---------------|
| P0-1 | **Migration numbering still unlanded on `main` (#8 / JWT / #4)** | **Current tip (`37fd9cf`) already has linear chain:** `0080` → `0081_sponsored_ad` → `0082_native_refresh_token` (**depends on `0081_sponsored_ad`**, not `0080`) → `0083–0085` OfficialClass (renumbered from #4). `main` leaf remains `0080` only. #8 MERGEABLE on `main`; #4 CONFLICTING (still owns old `0081–0083` names). Tip carries CreateModel for Sponsored/Official **without** full product ORM for those features (JWT `NativeRefreshToken` model exists). #13 must not land alone. | Preferred order onto `main`: land **#8** → land JWT with `0082` dep **`0081`** (as on tip; do not use #13 alone) → rebase/renumber **#4** to `0083+` with product models → disposable + staging migrate OK → human approve before shared/prod migrate. |
| P0-2 | **No real-device Dev Build soak yet (Expo Go paused as soak path)** | Device validation package marks Dev Client as the real-API soak path; Expo Go remains a LAN smoke helper (`dev:iphone:api`) but is **not** the cutover soak. No checked-in human soak results. | Human completes [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) on an **EAS Development Build** (`com.wasewase.app.rn`), not Expo Go alone. |
| P0-3 | **Push notification real delivery (Bearer push-token path, APNs)** | `/api/push-token/` Bearer allowlisted; `mobile/src/api/pushToken.ts` registers tokens only. No `expo-notifications` wiring / Expo Push / APNs end-to-end delivery proven. Parity matrix: “Expo Push delivery” still missing. | Device receives a real push on Dev Build; token register+unregister against local/test API; dual-write plan with Capacitor path documented before cutover. |
| P0-4 | **Existing-user login migration / SecureStore refresh soak** | JWT + SecureStore exist in code; release strategy requires refresh-rotation soak. One-click / seed only prove synthetic `demo@` login. | Multi-session soak: kill app, restore session, rotate refresh, logout/relogin, clock skew / 401 recovery — on Dev Build with non-mock auth. |
| P0-5 | **Keep App Store Bundle ID `com.wasewase.app` for eventual cutover; RN uses `.rn` until then** | `mobile/app.config.ts` hard-codes `com.wasewase.app.rn`; verify scripts refuse bare `com.wasewase.app`. | Do not ship RN under production Bundle ID until cutover approval. When cutover starts, rebuild under **`com.wasewase.app`** deliberately (not by editing day-to-day `.rn` defaults). |
| P0-6 | **Rollback plan (Capacitor remains live)** | [`RN_RELEASE_STRATEGY.md`](./RN_RELEASE_STRATEGY.md): Capacitor App Store binary stays live; production Django session/CSRF unchanged. | Phased App Store release only after metrics OK; keep Capacitor binary installable; JWT flag off (`WASE_NATIVE_JWT_AUTH_ENABLED=0`) preferred over schema rollback. Snapshot DB before any production migrate. |

---

## P1 — needed before cutover readiness, not all block planning

| ID | Gap | Notes |
|----|-----|-------|
| P1-1 | **OfficialClass (#4) renumber + product land** | After #8+#JWT leaf stable, renumber #4 → `0083+` / `0084` / `0085`, disposable migrate, reopen mergeable PR. Course-master research must not block cutover *product* only if explicitly deferred — renumber still required before #4 can land. |
| P1-2 | **Flea edit completeness** | Create multipart + delete own **done**; edit API absent (Django未提供). Need backend edit endpoint + RN UI, or accept “delete+recreate” as cutover policy. |
| P1-3 | **Org admin / management parity** | Member search/list/detail/posts/events/join chat **done**; org-follow APIなし; admin/management surfaces incomplete vs Capacitor. |
| P1-4 | **Settings parity leftovers** | Account hub / logout / avatar / block / bookmarks **done**; mute, notification prefs, account-delete API still missing. |
| P1-5 | **Deep links `/app/...` → Expo Router** | Capacitor paths not mapped; no RN Linking scheme table for `/app/...` → Expo Router screens. Required before store cutover (release strategy §4). |
| P1-6 | **OTA + `runtimeVersion` policy (no accidental prod Update)** | `runtimeVersion.policy = appVersion`; `updates.url` undefined on tip; EAS channels exist in `eas.json` but **no OTA publish without approval**. Keep production Update channel dark until cutover plan. |
| P1-7 | **iPhone real API validation on Dev Client** | Backend `smoke:real-api` / `perf:probe` / one-click LAN path exist; UI success not claimable until Dev Client checklist is filled. |
| P1-8 | **Large-data performance (FlashList / perf probes)** | Home FlashList + wall-clock `perf:probe` **done**; UI FPS / 100-post scroll / long DM not measured on device. Seed ≥100 posts / ≥80 DMs then fill device perf table. |

---

## P2 — deferred / flagged

| ID | Gap | Notes |
|----|-----|-------|
| P2-1 | **Coupons** | Not a student tab (prod parity: 5th tab is フリマ). `couponsEnabled=false`. Future tab only after flea→Discover IA. |
| P2-2 | **Discover flea IA moves** | Deferred; until then keep independent フリマ tab + flea deep links. |
| P2-3 | **Nice-to-have polish** | DM share cards; in-room group invite UI; delete message; rich notification deep links; etc. **Timetable/courses Cap→RN gaps** (other-user timetable, course talk delete; OfficialClass deferred) are detailed in [`COURSES_TIMETABLE_GAP.md`](./COURSES_TIMETABLE_GAP.md) — next recommended RN work: (1) other-user timetable, (2) talk message delete. |

---

## Bundle ID / live surface policy (non-negotiable)

| Surface | Bundle / host | Status |
|---------|---------------|--------|
| App Store (live) | Capacitor `com.wasewase.app` | **Keep** until cutover approval |
| RN development | `com.wasewase.app.rn` | Tip default; Expo Go / EAS development / Dev Client |
| Production API | Render / prod Django | **Do not** point RN soak at prod accounts/DB |
| RN production EAS profile | `EXPO_PUBLIC_ALLOW_LIVE_NETWORK=false` in production env on tip | Do not flip for soak |

---

## Rollback plan (summary)

1. **Before any main merge:** disposable SQLite only; reset candidate branches; no shared impact.
2. **After #8 only on main (pre-JWT):** revert PR before production migrate, or restore pre-migrate snapshot. Never delete applied `0081_sponsored_ad.py`.
3. **After #8+#JWT on main:** prefer forward-fix; feature-flag JWT off; snapshot/restore only with ops approval.
4. **App Store:** Capacitor binary remains the rollback channel; do not remove Capacitor until RN metrics OK on phased release.
5. **If #13 applied on shared DB:** stop; keep modules matching `django_migrations`; escalate — do not fake rows or delete applied files.

---

## Checklist — user actions for Dev Build soak

Do this on a Mac + physical iPhone on the same Wi‑Fi. Agents cannot check these boxes.

### A. Build & install

- [ ] Check out tip containing `db15159` (or later gap-review tip)
- [ ] `cd mobile && npm ci`
- [ ] Confirm Bundle ID will be `com.wasewase.app.rn` (never production `com.wasewase.app` for this soak)
- [ ] `npx eas build --profile development --platform ios`
- [ ] Install the Development Build on device (TestFlight internal / direct install — not App Store production)
- [ ] Pause Expo Go as the soak client; use it only for optional LAN smoke if needed

### B. Local / test API

- [ ] On Mac: `npm run prepare:iphone-db` then `npm run dev:iphone:api` **or** follow [`IPHONE_DEVICE_VALIDATION.md`](./IPHONE_DEVICE_VALIDATION.md) Django + seed steps
- [ ] Confirm `IPHONE_READY=1` / `LOGIN_API_PROBE` OK (tokens not printed)
- [ ] Point Dev Client at LAN API: `EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true`, `EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false`, `EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:8000`
- [ ] `npm run start:iphone-local` and open the Dev Client (not Expo Go)

### C. Auth soak

- [ ] Login `demo@waseda.jp` / `demo-pass-123`
- [ ] Force-quit → relaunch → SecureStore session restores
- [ ] Stay logged in across refresh rotation / overnight if possible
- [ ] Logout → relogin; confirm 401 recovery UX
- [ ] Mis-set a production host and confirm client refusal

### D. Feature smoke (parity-critical)

- [ ] Home feed scroll (≥100 seeded posts), compose, like, reply, image multipart
- [ ] DM 1:1 + Group DM + requests; long history scroll
- [ ] Notifications list + mark-read
- [ ] Flea purchase/consult/chat + exhibit create/delete
- [ ] Timetable / courses enroll / talk / reviews
- [ ] Organizations list/detail/recruiting chat
- [ ] Settings hub / avatar / block / bookmarks / logout
- [ ] Airplane mode ON→OFF recovery

### E. Push (P0-3)

- [ ] Register device push token via Bearer `/api/push-token/` from Dev Build
- [ ] Trigger a test notification from local/test backend
- [ ] Confirm banner / inbox delivery on lock screen (APNs path)
- [ ] Unregister token on logout

### F. Perf (P1-8)

- [ ] Run `npm run perf:probe` against local API; attach wall-clock log
- [ ] Fill Home / feed scroll / long DM / keyboard / image rows in device validation table
- [ ] Note jank; no FPS assertion required yet

### G. Explicit non-goals for this soak

- [ ] No production `DATABASE_URL` / Render migrate
- [ ] No EAS Update publish to production channel
- [ ] No App Store submit under `com.wasewase.app`
- [ ] No main merge from this soak alone

---

## What is already green on tip (do not re-litigate)

- Feature parity matrix: core social / DM / market / courses / orgs / settings hubs marked **done** (gaps called out above)
- Bearer allowlist: `/api/v1/*`, `/api/timetable/*`, `/api/push-token/`
- GitHub Actions `rn-ci.yml` mobile + django
- Real-API smoke harness + synthetic seed + one-click LAN Django
- Coupons flagged off; production live-network default false on production EAS profile
- Capacitor + session CSRF SPA path unchanged when JWT flag off

---

## Suggested next engineering order (after this review)

1. Human: Dev Build soak checklist (P0-2, P0-4, P1-7, P1-8)
2. Engineering: push delivery path (P0-3)
3. Integration: ordered migration land plan execution when approved (P0-1) — still **NO-GO** until approved
4. Parity closeout: flea edit / settings leftovers / org admin / deep links (P1)
5. Cutover packet: Bundle ID flip plan + OTA policy + Capacitor rollback metrics (P0-5, P0-6, P1-6)

Review date: refreshed on tip `37fd9cf` (migration DAG / courses–timetable gap audit). Prior authoring: Phase 6 WS-C on `db15159`.
