# Firebase config for RN Dev Client (`com.wasewase.app.rn`)

These files are **not committed** (secrets / per-app Firebase apps).

Place them here before creating a Development Build that needs FCM:

| File | Path |
|------|------|
| iOS | `mobile/config/firebase/GoogleService-Info.plist` |
| Android | `mobile/config/firebase/google-services.json` |

## Important

- Bundle / package must be **`com.wasewase.app.rn`** — do **not** reuse Capacitor production `com.wasewase.app` plist unless Firebase Console has a **separate** iOS app for `.rn`.
- Capacitor production push stays on its own Firebase iOS/Android apps.
- `app.config.ts` wires `googleServicesFile` only when these files exist, so CI/typecheck without secrets still works.
- After adding files: rebuild Dev Client (`eas build --profile development`). Agents do not submit EAS builds.

See [`docs/RN_PUSH.md`](../../../docs/RN_PUSH.md) and [`docs/RN_DEVICE_VERIFY_ONCE.md`](../../../docs/RN_DEVICE_VERIFY_ONCE.md).
