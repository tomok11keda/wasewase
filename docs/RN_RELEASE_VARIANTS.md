# RN release variants (development vs production)

Accuracy: tip including release-variant PR. Agents do **not** run EAS production build or App Store submit without explicit approval.

## Matrix

| Variant | Selected when | Bundle / package | App name | Scheme | API | Firebase path | APS |
|---------|---------------|------------------|----------|--------|-----|---------------|-----|
| **development** | default; `EAS_BUILD_PROFILE=development\|preview\|development-simulator` | `com.wasewase.app.rn` | わせわせ Dev | `wasewase-dev` | Local / LAN / optional Tailscale / tunnel | `mobile/config/firebase/GoogleService-Info.plist` | `development` |
| **production** | `EAS_BUILD_PROFILE=production` or `WASE_RELEASE_VARIANT=production` only | `com.wasewase.app` | わせわせ | `wasewase` | `https://wasewase.onrender.com` (allowlist) | `mobile/config/firebase/production/GoogleService-Info.plist` | `production` |

`EXPO_PUBLIC_CHANNEL=production` in `.env.local` alone **does not** select the production variant (prevents local env from poisoning store config).

## Fail-fast rules

1. Bundle ID must match Firebase `BUNDLE_ID` / Android `package_name`.
2. Production builds **require** the production iOS plist (mismatch or missing → config/prebuild fails).
3. Production ignores `EXPO_PUBLIC_API_BASE_URL` (`.env.local`). Uses `EXPO_PUBLIC_PRODUCTION_API_BASE_URL` only.
4. Production runtime refuses localhost, Tailscale, ngrok/cloudflare tunnels.
5. Development runtime still **blocks** production hosts (soak stays on disposable Django).

```bash
cd mobile
npm run verify:release-variant
EAS_BUILD_PROFILE=production npm run verify:release-variant   # needs prod Firebase on disk
```

## EAS profiles (`mobile/eas.json`)

| Profile | Variant | Notes |
|---------|---------|-------|
| `development` | development | Dev Client, internal, existing Dev Build path unchanged |
| `development-simulator` | development | Simulator + mock |
| `preview` | development | Internal `.rn` |
| `production` | production | `distribution: store`, `autoIncrement: buildNumber`, live prod API env |

## Version / signing notes (Cap → RN store update)

| Item | Cap live (repo) | RN production config | Status |
|------|-----------------|----------------------|--------|
| Bundle ID | `com.wasewase.app` | same | Wired |
| Marketing version | `1.0.2` (Xcode) | `2.0.0` (app.config) | Wired — must be accepted in ASC |
| iOS build | `36` | starts `37` + EAS `autoIncrement` | Wired in config; **signing certs unconfirmed on agent** |
| APS entitlement | Cap push | `aps-environment: production` | Wired in config; **Apple/EAS cert mapping unconfirmed** |
| Firebase / APNs | Cap Firebase app | production/ plist must be Cap Bundle ID | **Human: confirm plist BUNDLE_ID + APNs key on that Firebase iOS app** |
| API | `https://wasewase.onrender.com/app/` (Cap WebView) | `https://wasewase.onrender.com` JWT API | Wired; **Render JWT flags / review account unconfirmed** |
| `expo-dev-client` | n/a | omitted on production variant | Wired |

## Unverified (report — do not claim done)

- Apple Distribution / push production certificate attached to EAS credentials for `com.wasewase.app`
- Firebase Console: production iOS app APNs Auth Key linked and matching Cap
- App Store Connect app record will accept RN binary as update of existing Cap listing
- Production Django: `WASE_NATIVE_JWT_AUTH_ENABLED` (or equivalent) for review login
- ASC screenshots, privacy answers, review demo account

## Safety

- Do not run `eas build --profile production` / `eas submit` / Render deploy / prod DB from agents without approval.
- Development Dev Builds and `verify:iphone:once` remain on `.rn` + local API.
