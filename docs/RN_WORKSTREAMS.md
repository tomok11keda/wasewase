# Parallel Workstreams (WaseWase 2.0)

Shared contracts live in `mobile/src/api/contracts.ts` and tokens in `mobile/constants/theme.ts`.  
Query keys: `mobile/src/api/queryKeys.ts`. **Do not fork field names.**

Integration tip: `cursor/rn-integration-baseline-e87e`  
(backend: JWT+CSRF tip · mobile: iPhone prep + home interactions)

## Streams

| ID | Scope | Own paths (prefer) | Avoid editing |
|----|-------|--------------------|---------------|
| **A** | Backend API / auth / migrations | `app/native_*`, `app/native_bearer_middleware.py`, `app/migrations/0082_*`, `wasewase/settings.py` | `mobile/**` |
| **B** | Home, posting, profiles, messaging | `mobile/app/posts/**`, `mobile/app/users/**`, `mobile/src/api/timeline*`, `mobile/src/api/profile.ts`, future `mobile/src/api/dm.ts` | Django migrations |
| **C** | Discover, timetable, courses, flea | `mobile/app/(tabs)/discover.tsx`, `timetable.tsx`, `courses.tsx`, `flea.tsx` (+ stack `app/flea/*`) | Home FlashList core |
| **D** | Shared UI, nav, native UX, QA | `mobile/components/**`, `mobile/constants/theme.ts`, `mobile/app/_layout.tsx`, `mobile/scripts/verify_*.mjs` | Business API serializers |

## Branch naming

`cursor/rn-ws-<stream>-<topic>-e87e` branched from `cursor/rn-integration-baseline-e87e`.

## Migration rule

- Never delete applied shared migrations.
- Sponsor `#8` (`0081`) and JWT `0082` coordination: rebase JWT onto sponsor or empty-merge — see `scripts/verify_migration_dag.py`.
- Course-master `#4` renumbers after `#8`+JWT land.

## Feature flags

- Tabs: production parity `ホーム/見つける/時間割/授業/フリマ` (no coupons student tab)
- Coupons: `featureFlags.couponsEnabled = false` (deferred)
- Native JWT: `WASE_NATIVE_JWT_AUTH_ENABLED` (default off in prod)
