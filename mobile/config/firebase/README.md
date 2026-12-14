# Firebase configs (release variants)

These files are **not committed** (secrets / per-app Firebase apps).  
`.gitignore` under this folder (and the repo root) must stay in place.

| Variant | Bundle ID | iOS path | Android path |
|---------|-----------|----------|--------------|
| **development** | `com.wasewase.app.rn` | `GoogleService-Info.plist` | `google-services.json` |
| **production** | `com.wasewase.app` | `production/GoogleService-Info.plist` | `production/google-services.json` |

`app.config.ts` + `npm run verify:release-variant` fail if `BUNDLE_ID` / `package_name` disagree with the active variant.

## How they reach EAS Build (without GitHub)

1. **`.easignore` (primary for Mac builds)**  
   Repo-root `.easignore` re-includes both development and `production/` Firebase files at the end.

2. **EAS file environment variables**  
   - Development: `GOOGLE_SERVICES_PLIST` / `GOOGLE_SERVICES_JSON`  
   - Production (preferred): `GOOGLE_SERVICES_PLIST_PRODUCTION` / `GOOGLE_SERVICES_JSON_PRODUCTION`  
     (falls back to the unscoped names on production workers)  
   `eas-build-pre-install` copies them into the variant directory.

## Important

- Development Dev Builds keep using `.rn` plists — do not overwrite them with the Cap production plist.
- Production store builds must use the **Cap / App Store** Firebase iOS app (`com.wasewase.app`) and production APNs.
- Agents do not submit EAS builds or upload secrets to GitHub.

## Verify (no secret dump)

```bash
cd mobile
npm run verify:eas-firebase-archive
npm run verify:release-variant
EAS_BUILD_PROFILE=production npm run verify:release-variant
```

See [`docs/RN_RELEASE_VARIANTS.md`](../../../docs/RN_RELEASE_VARIANTS.md) and [`docs/RN_PUSH.md`](../../../docs/RN_PUSH.md).
