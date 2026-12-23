# App Review — AR-P0 execution pack

Accuracy: **`main` @ `7ad6006`**（#75–#83 tip; was `1b2107e` at first pack）.  
**Calendar:** original 2026-12-16 target missed; freeze continues; see [`AR_REVIEW_DEC21.md`](./AR_REVIEW_DEC21.md).  
Agents do **not** run EAS prod, App Store Connect submit, Render env changes, or prod DB without approval.

Cross-links: [`AR_REVIEW_DEC21.md`](./AR_REVIEW_DEC21.md) · [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) · [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md) · [`RN_PUSH.md`](./RN_PUSH.md) · [`RN_LINKED_PROFILES.md`](./RN_LINKED_PROFILES.md) · [`IPHONE_DEV_BUILD.md`](./IPHONE_DEV_BUILD.md) · [`RN_RELEASE_STRATEGY.md`](./RN_RELEASE_STRATEGY.md)

---

## Status board (agent + human) — 2026-12-21

| ID | Focus | Agent status | Human / device | Blocker |
|----|-------|--------------|----------------|---------|
| **AR-P0-JWT** | Render native JWT path | **DONE** — Phase 1+2; probe `400 invalid_credentials` | Confirm real prod account `200` | Review/prod credentials (human only) |
| **AR-P0-1** | Real-device soak (add / A→B→A / delete / logout) | **PLANNED** — concrete steps below | **OPEN** | Needs Dev Build on physical iPhone |
| **AR-P0-2** | FCM token follows profile switch | **PARTIAL** — Django A→B→A + client sync tests green | **OPEN** | Device delivery; Mac holds `.rn` Firebase (absent on agent) |
| **AR-P0-3** | SecureStore / JWT / cache / DM / notif isolation | **PARTIAL** — fence + `queryClient.clear` + CI verify scripts green | **OPEN** | Mid-switch kill / overnight / stale UI need device |
| **AR-P0-4** | Cap ↔ RN compatibility audit | **DONE (read-only)** — see §4 | — | Dual path intentional; Cap routes untouched |
| **AR-P0-5** | Prod API / Bundle ID / EAS / signing / update path | **CODE DONE** (#81 variants) | **OPEN** | Production Firebase + EAS Distribution/APNs on Mac |
| **AR-P0-6** | ASC materials (screenshots, review acct, privacy) | **CHECKLIST READY** — see §6 | **OPEN** | Screenshots / review account / privacy answers not filled |

**Verdict for formal submit (2026-12-21):** **NO-GO** until device soak (1–3), production signing/Firebase, ASC packet, and real prod JWT login are done. Agent must not submit.

---

## 1. AR-P0-1 — Device soak plan (linked profiles)

Prerequisite: 「わせわせ Dev」(`com.wasewase.app.rn`) on a **physical** iPhone, Mac on same path as [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md). Use disposable SQLite only (never Render).

### Demo credentials (local seed only)

- Email: `demo@waseda.jp`
- Password: `demo-pass-123`

### Checklist (fill on device)

| Step | Action | Pass criteria | Result |
|------|--------|---------------|--------|
| 1.1 | Login as demo | Home feed loads; Settings shows `@` handle | |
| 1.2 | Settings → **アカウントを追加** | Form shows max=2, no re-auth copy | |
| 1.3 | Create profile B (`username` + display name) | Lands on home as B; switcher shows A+B | |
| 1.4 | Switch B → A | Feed/DM identity is A; no B drafts in A | |
| 1.5 | Switch A → B → A | Each switch completes; busy disables double-tap | |
| 1.6 | Delete sibling (current B, keep A) | Confirm copy mentions sibling remains; stays logged in as A | |
| 1.7 | Recreate B then **WaseWaseから完全退会** | Confirm `DELETE_ALL`; lands on login; cannot restore without re-login | |
| 1.8 | Re-login → logout | Session clears; relaunch stays logged out | |
| 1.9 | Optional: kill app mid-switch | Relaunch requires login (transition recovery) | |

### Next single human step (2026-12-21)

> On **Mac** (do only this first — keeps SQLite/FCM):
>
> ```bash
> bash scripts/mac_resume_iphone_soak.sh
> ```
>
> When Metro/API are up, on **iPhone**: open **わせわせ Dev** and login `demo@waseda.jp` / `demo-pass-123`, then continue §1 checklist.
>
> If `.rn` Firebase / Dev Build is missing on that Mac, place `GoogleService-Info.plist` (and optional `google-services.json`) under `mobile/config/firebase/` for Bundle ID `com.wasewase.app.rn` (do not commit) and run `npm run verify:eas-firebase-archive` before rebuilding.

---

## 2. AR-P0-2 — FCM ownership follows switch

### Automated (green on `1b2107e`)

| Gate | Evidence |
|------|----------|
| Server A→B→A reassigns same token | `app/test_native_profile_push.py` |
| Token uniqueness + Bearer POST/DELETE | `app/test_native_bearer_push_token.py` |
| Client `syncPushOwnershipForUser` invalidates cache then POST | `mobile/src/push/pushOwnership.ts` + `verify_push_seam.mjs` / `verify_profile_session.mjs` |
| Cap SPA push path untouched | Same `/api/push-token/`; Cap Bundle ID separate |

### Device verification (human)

| Step | Action | Pass |
|------|--------|------|
| 2.1 | After login A, confirm Dev Diagnostics / server row: token bound to A | |
| 2.2 | Switch to B; wait ~2s; confirm **same FCM string**, `user_id=B` | |
| 2.3 | Switch back to A; confirm rebound to A; row count still 1 | |
| 2.4 | `python manage.py send_dev_push_probe --email demo@waseda.jp --send` while on A → receive | |
| 2.5 | Switch to B; probe B’s email/user → A must **not** get B’s push | |
| 2.6 | Logout → token DELETED; no further probes deliver | |

**Blocker:** Firebase files absent in agent workspace → iOS FCM `getToken()` skipped until Mac places files + new Dev Build.

---

## 3. AR-P0-3 — Session / cache / DM / notification isolation

### Code contracts (CI)

| Concern | Mechanism | Files |
|---------|-----------|-------|
| JWT pair atomicity | `wase.auth.session.v1` + transition marker | `mobile/src/auth/tokenStore.ts` |
| Stale HTTP | `bumpRequestFence` → `stale_response` | `requestFence.ts`, `client.ts` |
| Query cache | `queryClient.clear()` on publish/logout | `AuthProvider.tsx` |
| Push bind | sync on `me.user.id` change | `pushOwnership.ts`, `PushNotificationBootstrap.tsx` |
| DM extras | room screens reset on userId change | Phase B DM resets (CI `verify_profile_session.mjs`) |

### Device soak (human)

| Step | Action | Pass |
|------|--------|------|
| 3.1 | Open DM draft on A; switch to B | Draft/optimistic A content gone on B |
| 3.2 | Load home on A; switch to B before paint settles | No A posts flash as B’s feed |
| 3.3 | Kill app during switch | Relaunch → login (no half session) |
| 3.4 | Background overnight / ≥1h | Relaunch still authenticated or clean 401→login |
| 3.5 | Force 401 (revoke refresh on server if available) | Client clears; no Cap cookie bleed |

---

## 4. AR-P0-4 — Capacitor ↔ RN compatibility (read-only)

| Area | Capacitor (live) | RN (`.rn`) | Compatible? |
|------|------------------|------------|-------------|
| Bundle | `com.wasewase.app` (`capacitor.config.json`, Xcode) | `com.wasewase.app.rn` (`app.config.ts`) | **Yes — parallel apps** |
| Auth | Session cookie + CSRF SPA | Bearer JWT + SecureStore | **Yes — flag-gated; Cap unchanged when JWT off** |
| Linked profiles | `POST /api/v1/me/linked-profiles/{create,switch,delete}/` cookie | `POST /api/v1/native/auth/profiles/*` + `switch-profile/` + refresh | **Yes — dual API; SPA routes untouched** |
| Push register | `POST/DELETE /api/push-token/` FCM | Same endpoint + Bearer | **Yes — Cap contract preserved** |
| Push ownership | SPA `NativePushSessionSync` on user id | `syncPushOwnershipForUser` | **Parity intended** |
| Deep links | `/app/...` + Cap scheme | `wasewase-dev://` + mapper; Universal Links FUTURE | **Partial** — store cutover needs Associated Domains |
| Tabs | ホーム→見つける→時間割→授業→フリマ | Same first-release policy | **Yes** |
| Feature flags | Prod defaults | Sponsor / JWT / OfficialClass default **OFF** on main | **Safe for Cap** |

**Finding:** No merge of #75–#78 changed Cap cookie linked-profile routes. RN cannot silently replace the live binary without Bundle ID cutover (AR-P0-5).

---

## 5. AR-P0-5 — Prod API / Bundle ID / EAS / env (read-only)

| Item | Finding | Severity |
|------|---------|----------|
| Live App Store binary | Capacitor `com.wasewase.app` | Keep until RN binary accepted |
| RN Bundle ID variants | **Wired** — development `.rn` / production `com.wasewase.app` via [`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md) | Human: confirm Firebase+signing |
| EAS `development` | Dev Client, live network ON, mock OFF | OK for soak |
| EAS `production` | store distribution + formal prod API allowlist | **Do not build until approval**; signing/Firebase prod still open |
| Render native JWT | **ON** (human, 2026-12-16) — dummy probe OK | Real review-account `200` still open |
| EAS `submit.production` | Empty stub in `eas.json` | Not configured for Connect |
| API host allowlist | Dev blocks production hosts; production profile pins Render | Blocks accidental prod writes from Dev |
| Firebase in repo | Intentionally absent; `.easignore` re-includes when present on Mac | Blocks FCM / prod verify until human places files |
| Signing / APS | `aps-environment: development` in app.config for Dev Builds | Release archive needs distribution entitlement (human/EAS) |
| OTA | Disabled | Good — no silent prod JS |
| Update path for existing users | **Policy decided:** update existing listing as `com.wasewase.app` (RN production variant); keep `.rn` for Dev | Cutover after soak + signing |

**Agent will not:** `eas build --profile production`, `eas submit`, Render deploy, or set `DATABASE_URL` to prod.

---

## 6. AR-P0-6 — App Store Connect packet checklist

Fill before any submit approval. Items marked **missing** need human content.

| Item | Status | Notes |
|------|--------|-------|
| App name / subtitle | Partial | Cap live name「わせわせ」; RN Dev name「わせわせ Dev」 |
| Bundle ID decision | **DECIDED** | Update existing `com.wasewase.app`; retain `.rn` for Dev |
| Version / build | Partial | RN `version: 2.0.0` in app.config; Cap store version is separate |
| Screenshots (6.7" / 6.5" / 5.5") | **Missing** | Capture from soak build after AR-P0-1 |
| App Preview video | Optional | — |
| Description / keywords / support URL | **Missing** | Reuse Cap metadata or draft 2.0 copy |
| Privacy Nutrition Labels | **Missing** | Account, contacts?, photos (picker), push; no tracking SDK claimed in RN config |
| App Privacy Policy URL | Assume Cap URL still valid — **confirm** | |
| Export compliance | Ready in config | `ITSAppUsesNonExemptEncryption: false` |
| Review notes | Draft | “Demo: local seed only for Dev; production review account TBD” |
| Review demo account | **Missing** | Need **prod or staging** account if binary hits prod API; `demo@` is local-only |
| Sign-in required | Yes | Document JWT vs Cap cookie for reviewers |
| Contact / age rating | Reuse Cap — **confirm** | |
| Dual-app note | Required if shipping `.rn` | Explain parallel Dev vs live Cap |

---

## Automated evidence (this pack)

```bash
# Mobile gates (profile / push / gap)
cd mobile && node --test \
  scripts/verify_profile_auth.mjs \
  scripts/verify_profile_session.mjs \
  scripts/verify_linked_profiles_ui.mjs \
  scripts/verify_push_seam.mjs \
  scripts/verify_push_e2e_gate.mjs \
  scripts/verify_ar_p0_dec16.mjs

# Django (disposable test DB)
python manage.py test app.test_native_profiles \
  app.test_native_profile_push app.test_native_bearer_push_token
```

Ran on agent workspace: **mobile profile/push/gap OK**; **20 Django tests OK**.

---

## Shortest path to 12/16 submit

1. **Human:** Firebase `.rn` files + `verify:eas-firebase-archive` (step in §1).
2. **Human:** `eas build --profile development --platform ios` → install on device.
3. **Human:** Fill AR-P0-1 + 2 + 3 checklists on device (local Django / tunnel — not Render).
4. **Human decision:** Bundle ID policy (§5 A/B/C). Until C is approved, **do not** replace Cap live binary with RN.
5. **Human:** ASC packet (§6) after soak; agent waits for explicit approve before EAS production / submit / Render.

Freeze: no new product features or cosmetic UI until after submit decision.
