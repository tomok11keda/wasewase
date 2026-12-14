# Render native login 401 — root cause & deploy plan

Accuracy: live probe + `main` @ `1cf404d` (2026-12-14).  
**No Render deploy / prod DB / EAS production / App Store actions in this doc.**

## Symptom

```http
POST https://wasewase.onrender.com/api/v1/native/auth/login/
→ 401 {"ok":false,"error":"unauthorized","message":"authentication_required"}
```

Not `native_auth_disabled` (404) and not `invalid_credentials` (400).

## Root cause

`BrowseModeGateMiddleware` rejects anonymous `/api/v1/*` paths that are **not** on `BROWSE_MODE_ALLOW_PREFIXES`, returning `authentication_required` **before** the native view runs.

| Evidence | Meaning |
|----------|---------|
| Live `POST /api/v1/native/auth/login/` → 401 gate | `/api/v1/native` **not** allowed on live process |
| Live `POST /api/v1/this-does-not-exist-xyz/` → same 401 | Unknown API paths share gate response |
| Live `POST /api/v1/me/linked-profiles/create/` → 403 `csrf_failed` | Request reached a view under allowed `/api/v1/me` |
| `main` allowlist includes `/api/v1/native` (since formal land `bc40975`) | Code on main is correct |
| `main` test `test_login_succeeds_when_browse_mode_gate_enabled` | Gate + JWT ON → 200 locally |

**Conclusion:** Live Render is running a build **without** the `/api/v1/native` browse-gate allowlist (and likely without native URLConf). Cap SPA + `/api/v1/me/*` work; Expo native JWT never reaches `native_login()`.

Secondary (after deploy, still blocked until approved): `WASE_NATIVE_JWT_AUTH_ENABLED` defaults **False** → view returns `native_auth_disabled` 404 until flag ON.

```
Client → BrowseModeGate
           ├─ live (old): 401 authentication_required   ← current
           └─ main: allow /api/v1/native → native_login()
                        ├─ JWT flag OFF: 404 native_auth_disabled
                        └─ JWT flag ON:  200 / 400 credentials
```

## Not the cause

- CSRF on native views (`@csrf_exempt`)
- Client sending wrong password (never reached auth)
- Bundle ID / Firebase (client-side only)

## Safe remediation plan (needs human approval per step)

### Phase 0 — already on main (no prod change)

- Allowlist + routes + tests present.
- Read-only canary: `python scripts/probe_native_auth_deploy.py --base https://wasewase.onrender.com`

### Phase 1 — deploy code only (JWT flag stays OFF) — **requires Render deploy approval**

1. Snapshot / confirm Auto-Deploy policy; take usual Render backup posture.
2. Deploy `main` (or commit containing `/api/v1/native` allowlist + native URLconf). Do **not** enable JWT yet.
3. Re-probe: expect **`404 native_auth_disabled`** (proves gate + route live).
4. Cap SPA smoke: cookie login / timeline still OK.

### Phase 2 — enable JWT — **separate approval**

1. Set Render env `WASE_NATIVE_JWT_AUTH_ENABLED=true` (+ ensure `WASE_JWT_SIGNING_KEY` set, never log it).
2. Probe with a **staging/review** account only: expect 200 token pair or 400 invalid_credentials (never 401 gate).
3. RN production variant may then hit Render (still needs EAS prod approval).

### Phase 3 — out of scope here

EAS production build, App Store submit.

## Local / Dec 16 soak (no Render)

Use `.rn` Dev Build + disposable sqlite. Native login works with `WASE_NATIVE_JWT_AUTH_ENABLED=1` and gate off or allowlist present. See [`AR_REVIEW_READINESS.md`](./AR_REVIEW_READINESS.md) and `scripts/mac_resume_iphone_soak.sh`.
