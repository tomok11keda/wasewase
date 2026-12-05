# Release strategy (Capacitor → RN)

## Keep live today

- App Store Capacitor app (`com.wasewase.app`)
- Production Django + PostgreSQL (accounts, data, permissions unchanged)
- Session cookie + CSRF SPA auth

## RN development track

- Separate bundle: `com.wasewase.app.rn` (Expo Go / EAS development)
- Local/test API only (`EXPO_PUBLIC_ALLOW_LIVE_NETWORK` + host allowlist)
- Mock auth default for Expo Go

## Eventual cutover (requires explicit approval)

1. Feature parity on integration branch vs parity matrix `done`
2. EAS production build under **original** Bundle ID `com.wasewase.app`
3. Login persistence (SecureStore refresh rotation) soak-tested
4. Deep links: map `/app/...` Capacitor paths → Expo Router
5. Push: migrate `/api/push-token/` to Bearer-capable v1; dual-write during transition
6. EAS Update channel plan (no OTA without approval)
7. App Store phased release; Capacitor remains rollback until metrics OK

## Bottom tabs (first RN store release)

Match production Capacitor:

`ホーム → 見つける → 時間割 → 授業 → フリマ`

Coupons are **not** shown to students. A future IA may move flea into Discover and promote coupons to a tab — until then keep flea as the 5th tab and leave `featureFlags.couponsEnabled = false`.

## Do not block cutover on

- Coupons (deferred; no student tab)
- Flea IA move into Discover (deferred product decision)
- Course-master research `#4` until renumbered
