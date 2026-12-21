# App Review readiness — 2026-12-21

Accuracy: **`main` @ `7ad6006496d83ac67c9ec07d02e118aec20f25de`** (#83 tip).  
Feature freeze remains: no UI polish / new product features for submit.  
Agents do **not** run EAS production, App Store submit, Render env changes, or prod DB mutation without separate approval.

Cross-links: [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) · [`AR_REVIEW_READINESS.md`](./AR_REVIEW_READINESS.md) · [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) · [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md) · [`NATIVE_JWT_RENDER_401.md`](./NATIVE_JWT_RENDER_401.md)

---

## Verdict

| Gate | Result |
|------|--------|
| RN code on `main` (profiles, variants, JWT routes) | **GO** |
| Render Phase 1 deploy (`7ad6006`, JWT OFF) | **DONE** (2026-12-16) |
| Render Phase 2 JWT ON + dummy auth reachability | **GO** — probe `400 invalid_credentials` (not gate 401 / not disabled 404) |
| Cap SPA after JWT ON | **GO** (anonymous smoke: `/app/`, `/me/`, linked-profiles CSRF path) |
| Real prod account JWT login `200` | **OPEN** (human; do not paste passwords into chat) |
| Latest `.rn` iPhone soak (profiles / FCM / isolation) | **OPEN** (Mac + iPhone) |
| EAS App Store signing + Firebase APNs production | **OPEN** (Mac) |
| ASC packet (screenshots, review account, Privacy, notes) | **OPEN** (human) |
| **Formal App Review submit** | **NO-GO** |

---

## Closed since Dec 16 target

| Item | Evidence |
|------|----------|
| BrowseModeGate `/api/v1/native` undeployed | Phase 1 deploy of `7ad6006` |
| JWT flag / signing key | Human set `WASE_JWT_SIGNING_KEY` + `WASE_NATIVE_JWT_AUTH_ENABLED=true` |
| Dummy native login | `python scripts/probe_native_auth_deploy.py` → `ROUTE_LIVE_AUTH_REACHED` |
| Release-variant **code** | #81 on main; development `verify:release-variant` OK on agent |

---

## P0 blockers (submit) — Dec 21

| ID | Focus | Status | Owner |
|----|-------|--------|-------|
| **AR-P0-JWT-PROD** | Real production account → native login `200` + token pair (never log tokens) | **OPEN** | Human (Render already ON) |
| **AR-P0-1** | Latest RN Dev Build soak: login / add B / A→B→A / delete / logout | **OPEN** | Mac env + iPhone |
| **AR-P0-2** | FCM ownership + delivery on profile switch | **PARTIAL** — CI green; device OPEN | Mac Firebase `.rn` + iPhone |
| **AR-P0-3** | SecureStore / fence / DM / kill mid-switch isolation | **PARTIAL** — CI green; device OPEN | iPhone |
| **AR-P0-5** | EAS production signing + APNs for `com.wasewase.app` | **OPEN** | Mac (`eas credentials`) |
| **AR-P0-FB-PROD** | Production Firebase plist under `mobile/config/firebase/production/` + `verify:release-variant` | **OPEN** — agent has `.gitkeep` only | Mac |
| **AR-P0-6** | ASC: screenshots, review account, Privacy Nutrition, Review Notes | **OPEN** | Human / ASC |
| AR-P0-4 | Cap ↔ RN API compatibility | **DONE** (read-only) | — |

**Not blockers for freeze:** OfficialClass student UI (flag OFF), coupons tab, flea edit API, org admin — deferred P1/P2.

---

## Who does what

### Cloud VM (this agent) — done / can continue without approval

- Re-probe Render JWT reachability (read-only)
- Keep docs / checklists current; CI structural gates
- Draft ASC Review Notes skeleton (no secrets)
- **Cannot:** Mac soak, EAS login, place Firebase plists, ASC upload, prod login with real password

### Mac (you)

1. `bash scripts/mac_resume_iphone_soak.sh` (preserve `.data/iphone-dev*.sqlite3`)
2. Confirm `.rn` Firebase present → `cd mobile && npm run verify:eas-firebase-archive`
3. Place **production** Firebase under `mobile/config/firebase/production/` (do not commit) →  
   `EAS_BUILD_PROFILE=production npm run verify:release-variant`
4. `eas credentials -p ios` — confirm **production** Distribution + APS for `com.wasewase.app`
5. Firebase console: APNs key linked to **store** iOS app (`com.wasewase.app`)
6. Only after explicit approval: `eas build --profile production --platform ios`

### iPhone (you)

Against **local** Django / Dev Build first (not required to hit Render for soak):

1. Open **わせわせ Dev** → login `demo@waseda.jp` / `demo-pass-123`
2. Complete AR-P0-1…3 checklists in [`AR_P0_DEC16.md`](./AR_P0_DEC16.md)
3. After TestFlight/prod binary exists: one **review/prod account** JWT login (separate from soak)

### Render / ASC (you; approval gates)

- Prod JWT already ON — do not flip flags unless rollback
- Create ASC review account on **production**
- Screenshots from soak or TestFlight
- Submit only after signing + packet complete (**separate approval**)

---

## RN 5-tab vs Capacitor delta (reconfirm)

Student IA (both): **ホーム → 見つける → 時間割 → 授業 → フリマ**

| Area | Cap (live) | RN (`main`) | Submit risk? |
|------|------------|-------------|--------------|
| 5 tabs | Same order | Same (`mobile/app/(tabs)/_layout.tsx`) | No |
| Auth | Cookie + CSRF | Bearer JWT + SecureStore | Intentional dual path |
| Linked profiles | `/api/v1/me/linked-profiles/*` | `/api/v1/native/auth/profiles*` | Dual; Cap unchanged |
| Push | `/api/push-token/` | Same + Bearer | Need device proof |
| OfficialClass UI | Cap has product surfaces behind flags/API | RN: schema/flag OFF; no student OfficialClass UX required for 2.0 cutover | Defer |
| Coupons | Not student tab | Deferred | No |
| Flea edit | Cap may differ | Create/delete; edit API absent | Accept / P1 |
| Deep links | `/app/...` | Dev scheme + mapper; Universal Links FUTURE | Note in Review Notes |

Parity matrix: [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md). Course gaps: [`COURSES_TIMETABLE_GAP.md`](./COURSES_TIMETABLE_GAP.md).

---

## Shortest path to App Review submit

```text
1) Mac: resume soak env + .rn Firebase verify
2) iPhone: AR-P0-1 → 2 → 3 on Dev Build (local API)
3) Human: prod review account + curl/app JWT login 200 (once)
4) Mac: production Firebase + eas credentials (read-only confirm)
5) Approval: eas build --profile production
6) ASC: screenshots + Privacy + Review Notes + review account
7) Approval: submit for Review
```

Do **not** interleave new features. Keep Cap listing rollbackable until RN binary is accepted.

---

## ASC Review Notes skeleton (fill before submit)

```text
WaseWase 2.0 is a native (React Native / Expo) update of the existing listing
(com.wasewase.app). Capacitor WebView clients remain supported via session cookies;
this binary uses JWT against https://wasewase.onrender.com.

Review account: <ASC_REVIEW_EMAIL>
Password: <provide only in ASC>

Sign-in: email + password on the first screen.
Core tabs: Home, Discover, Timetable, Courses, Flea market.
Linked profiles: Settings → add account (max 2) → switcher.

Push notifications require notification permission; optional for core review.
Encryption: ITSAppUsesNonExemptEncryption = false (standard HTTPS only).
```

---

## Probe (read-only)

```bash
python scripts/probe_native_auth_deploy.py --base https://wasewase.onrender.com
# Expect: ROUTE_LIVE_AUTH_REACHED (400 invalid_credentials for dummy user)
```
