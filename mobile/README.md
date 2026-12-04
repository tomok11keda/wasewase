# WaseWase 2.0 Mobile (Expo)

React Native + Expo scaffold for the native mobile rebuild.
Phase 0 uses **mock data only** — no production login, no live Django writes.

## Stack

- Expo SDK 58 + Expo Router
- TypeScript
- FlashList
- Reanimated
- TanStack Query
- SecureStore seam (unused until auth phase)

## Commands

```bash
cd mobile
npm start          # Expo dev server
npm run typecheck
npm test
```

## Safety

- `apiConfig.allowLiveNetwork = false`
- Existing Capacitor/SPA apps are untouched
- Bundle id uses `.rn` suffix (`com.wasewase.app.rn`) to avoid colliding with production Capacitor app
