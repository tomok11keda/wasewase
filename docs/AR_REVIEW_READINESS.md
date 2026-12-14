# App Review readiness snapshot（post-#81）

Accuracy: **`main` @ `78e7cff`**. Agent VM read-only checks on 2026-12-14.  
No EAS production build / App Store submit / Render deploy / prod DB mutation performed.

Cross-links: [`RN_RELEASE_VARIANTS.md`](./RN_RELEASE_VARIANTS.md) · [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) · [`RN_DEVICE_VERIFY_ONCE.md`](./RN_DEVICE_VERIFY_ONCE.md)

---

## Verdict

| Gate | Result |
|------|--------|
| Release-variant **code** on main | **GO** (#81) |
| Development `verify:release-variant` | **GO** (Firebase optional) |
| Production `verify:release-variant` on agent | **NO-GO** — production plist absent on this VM |
| EAS Apple Distribution / APNs mapping | **UNCONFIRMED** — `eas` not logged in on agent |
| Production JWT usable on Render | **NO-GO (blocker)** — BrowseModeGate undeployed allowlist; see [`NATIVE_JWT_RENDER_401.md`](./NATIVE_JWT_RENDER_401.md) |
| Local iPhone soak environment on agent | **STOPPED** — sqlite preserved; Mac restart required |
| **Formal App Review submit** | **NO-GO** |

---

## 1–2. Release variants + Firebase

| Check | Result |
|-------|--------|
| `npm run verify:release-variant` (development) | OK — `com.wasewase.app.rn` |
| `EAS_BUILD_PROFILE=production npm run verify:release-variant` | FAIL — missing `mobile/config/firebase/production/GoogleService-Info.plist` |
| Variant unit tests | 7/7 pass |

### Safe Mac placement (do not commit; do not overwrite `.rn` files)

```bash
cd mobile
# Keep development files untouched:
#   config/firebase/GoogleService-Info.plist          → com.wasewase.app.rn
# Place Cap/store Firebase only under production/:
mkdir -p config/firebase/production
cp /path/to/store/GoogleService-Info.plist config/firebase/production/GoogleService-Info.plist
# optional Android:
# cp /path/to/store/google-services.json config/firebase/production/google-services.json

npm run verify:release-variant
EAS_BUILD_PROFILE=production npm run verify:release-variant
# Expect: bundle_id=com.wasewase.app and firebase_match=ok
```

---

## 3. EAS signing / APNs / Firebase (read-only — Mac)

Agent cannot run `eas credentials` (not logged in). On Mac:

```bash
cd mobile
eas whoami
eas credentials -p ios   # inspect development + production profiles; do not Reset
```

Confirm manually:

| Item | Expect |
|------|--------|
| Bundle `com.wasewase.app.rn` | Development distribution + APS development |
| Bundle `com.wasewase.app` | App Store Distribution + APS **production** |
| Firebase production plist `BUNDLE_ID` | Exactly `com.wasewase.app` |
| APNs key in Firebase iOS app for store Bundle ID | Linked (Cap parity) |

**Unverified on agent:** certificate expiry, whether EAS project already holds store credentials for `com.wasewase.app`.

---

## 4. Production JWT / Render (read-only probes)

Host probed: `https://wasewase.onrender.com` (Cap WebView origin).

| Probe | Result | Interpretation |
|-------|--------|----------------|
| `GET /api/v1/me/` | 200 `authenticated:false` | API up; SPA flags present |
| `GET /app/` → login | 200 SPA | Cap path live |
| `POST /api/v1/auth/login/` | 403 `csrf_failed` | SPA cookie login route exists |
| `POST /api/v1/native/auth/login/` | 401 `authentication_required` | **Root cause:** live `BrowseModeGate` lacks `/api/v1/native` allowlist (pre-`bc40975` deploy). View never runs. Details: [`NATIVE_JWT_RENDER_401.md`](./NATIVE_JWT_RENDER_401.md) |
| `wasewase.com` | DNS fail from agent | Not used as API base |

Code default: `WASE_NATIVE_JWT_AUTH_ENABLED=False`. Enabling requires **human Render env change** (out of scope until approval).

**Implication:** RN `eas` production profile points at Render, but **store RN binary cannot log in against current live API** until Render ships native auth URLs + JWT flag. Cap SPA remains the live client.

---

## 5. Mac Django / Metro / Tailscale diagnosis (agent VM)

| Resource | Status |
|----------|--------|
| Django / Metro / Expo | **Not running** on agent |
| Tailscale | **Not installed** on agent |
| `mobile/.env.local` | Absent on agent |
| Disposable sqlite | **Preserved** — `.data/iphone-dev.sqlite3`, `.data/iphone-dev-p0.sqlite3` |

### Safe resume on **your Mac** (keeps isolation DB)

Do **not** point at Render. Do **not** delete `.data/iphone-dev*.sqlite3`.

```bash
# From repo root on Mac
cd mobile

# 1) Prefer existing disposable DB (do not recreate unless corrupt)
#    prepare:iphone-db migrates; it should reuse .data/iphone-dev.sqlite3 when present.
npm run prepare:iphone-db

# 2) Start local API + Dev Client Metro (LAN). Campus Wi-Fi: add tunnels.
npm run verify:iphone:once
# or:
# npm run dev:iphone:client

# Tailscale (optional, if you already use it):
# export EXPO_PUBLIC_TAILSCALE_API_HOST=<device>.<tailnet>.ts.net
# export EXPO_PUBLIC_API_BASE_URL=https://$EXPO_PUBLIC_TAILSCALE_API_HOST
# export EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
# export EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
```

Stop later with `npm run stop:iphone:dev` (Ctrl-C). Sqlite files remain.

---

## 6. iPhone soak script (after Mac API is up)

Full checklist: [`AR_P0_DEC16.md`](./AR_P0_DEC16.md) §1–3.  
Demo: `demo@waseda.jp` / `demo-pass-123` against **local** Django only.

| Step | Action |
|------|--------|
| 1 | Open **わせわせ Dev** (`com.wasewase.app.rn`) |
| 2 | Login demo |
| 3 | Settings → アカウントを追加 → create B |
| 4 | A→B→A switch; confirm feed/DM identity |
| 5 | FCM: same token rebound (Dev Diagnostics / server row) |
| 6 | Delete sibling / logout |

---

## 7. App Store Connect gaps

| Item | Status |
|------|--------|
| Bundle / version policy | Wired in #81 (`2.0.0`, build ≥37) — **human ASC confirm** |
| Screenshots | **Missing** |
| Review demo account | **Missing** (prod account; `demo@` is local-only) |
| Privacy Nutrition Labels | **Missing** |
| Review notes | **Missing** (note Cap→RN / JWT) |
| Support / privacy URLs | Confirm Cap URLs still valid |
| Export compliance | Config `ITSAppUsesNonExemptEncryption: false` |

---

## Blockers for formal App Review (RN store update)

1. **Render does not currently accept native JWT login** (probe) — needs approved deploy + `WASE_NATIVE_JWT_AUTH_ENABLED`
2. **Production Firebase on build machine** + `verify:release-variant` production OK
3. **EAS store credentials / APNs production** confirmed on Mac
4. **Device soak** AR-P0-1…3 on `.rn` Dev Build (local API)
5. **ASC packet** screenshots + review account + privacy
