# Firebase config for RN Dev Client (`com.wasewase.app.rn`)

These files are **not committed** (secrets / per-app Firebase apps).  
`.gitignore` under this folder (and the repo root) must stay in place.

| File | Path |
|------|------|
| iOS | `mobile/config/firebase/GoogleService-Info.plist` |
| Android | `mobile/config/firebase/google-services.json` |

## How they reach EAS Build (without GitHub)

Git ignore alone drops them from `eas build` uploads. This repo uses **both** official Expo paths:

1. **`.easignore` (primary for Mac Dev Builds)**  
   Repo-root `.easignore` inherits ignore rules for secrets (`*.p8`, `.env`, etc.) but ends with:
   - `!mobile/config/firebase/GoogleService-Info.plist`
   - `!mobile/config/firebase/google-services.json`  
   So local files on the machine running `eas build` are archived, while GitHub stays clean.

2. **EAS file environment variables (cloud / no local file)**  
   Create file-type vars (dashboard or CLI), then rebuild:
   - `GOOGLE_SERVICES_PLIST` → iOS plist
   - `GOOGLE_SERVICES_JSON` → Android json  
   `eas-build-pre-install` copies them into this directory on the worker.  
   Prefer **secret** visibility. Do not commit the files.

`app.config.ts` sets `ios.googleServicesFile` / `android.googleServicesFile` only when a local file or env path is present (CI without secrets stays green).

## Important

- Bundle / package must be **`com.wasewase.app.rn`** — do **not** reuse Capacitor production `com.wasewase.app` plist unless Firebase Console has a **separate** iOS app for `.rn`.
- Capacitor production push stays on its own Firebase iOS/Android apps.
- Agents do not submit EAS builds or upload secrets to GitHub.

## Verify archive inclusion (no secret dump)

On Mac, after placing the plist:

```bash
cd mobile
npm run verify:eas-firebase-archive
# or:
# bash scripts/check_eas_firebase_archive.sh
```

Reports only path / bytes / `sha256_12`. Never prints plist/json contents.

Static CI check (no EAS login):

```bash
cd mobile && node --test scripts/verify_eas_firebase_archive.mjs
```

See [`docs/RN_PUSH.md`](../../../docs/RN_PUSH.md) and [`docs/RN_DEVICE_VERIFY_ONCE.md`](../../../docs/RN_DEVICE_VERIFY_ONCE.md).
