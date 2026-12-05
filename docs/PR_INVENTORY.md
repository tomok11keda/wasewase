# Open PR inventory (Phase 5 → Phase 6)

Do not close. Do not merge to main from this agent.  
Main integration plan: [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md)  
Release gaps: [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md)

| PR | Mergeable | Base | Head | Title |
|----|-----------|------|------|-------|
| #4 | CONFLICTING | `main` | `cursor/course-master-pilot-e87e` | Research: Commerce course-master Option B pilot (OfficialClass, no prod) |
| #8 | MERGEABLE | `main` | `cursor/sponsor-ads-mvp-e87e` | Sponsor ads MVP: home feed + Discover おすすめサービス |
| #9 | MERGEABLE | `main` | `cursor/wasewase-rn-scaffold-e87e` | WaseWase 2.0: Expo RN scaffold (Phase 0 mock-only) |
| #10 | MERGEABLE | `main` | `cursor/native-jwt-auth-e87e` | Native JWT auth API (feature-flagged, SPA-safe) |
| #11 | MERGEABLE | `cursor/wasewase-rn-scaffold-e87e` | `cursor/native-jwt-mobile-e87e` | RN Phase 1: native JWT login / SecureStore / me (mock-safe) |
| #13 | MERGEABLE | `cursor/native-jwt-auth-e87e` | `cursor/migration-0081-resolve-e87e` | Resolve 0081 migration leaf conflict (sponsor ads ↔ native JWT) |
| #15 | MERGEABLE | `cursor/migration-0081-resolve-e87e` | `cursor/phase15-native-api-e87e` | Phase 1.5: native signup/OTP/reset + Bearer timeline adapter |
| #16 | MERGEABLE | `cursor/native-jwt-mobile-e87e` | `cursor/phase15-native-mobile-e87e` | Phase 1.5 mobile: auth completion APIs + timeline seam |
| #17 | MERGEABLE | `cursor/phase15-native-api-e87e` | `cursor/phase2-bearer-csrf-fix-e87e` | Phase 2 security: Bearer CSRF fix + migration decouple |
| #18 | MERGEABLE | `cursor/phase15-native-mobile-e87e` | `cursor/phase2-home-timeline-e87e` | Phase 2: Home FlashList timeline (infinite query) |
| #19 | MERGEABLE | `cursor/phase2-bearer-csrf-fix-e87e` | `cursor/iphone-security-matrix-e87e` | iPhone prep security: Bearer×session matrix + migration DAG |
| #20 | MERGEABLE | `cursor/phase2-home-timeline-e87e` | `cursor/iphone-dev-prep-e87e` | iPhone prep: Expo .rn development build + local API gates |
| #21 | MERGEABLE | `cursor/iphone-security-matrix-e87e` | `cursor/rn-integration-baseline-e87e` | RN integration baseline + home interactions slice |
| #22 | MERGEABLE | `cursor/rn-integration-baseline-e87e` | `cursor/rn-ws-a-bearer-e87e` | WS-A: Bearer JWT allowlist for /api/timetable/* |
| #23 | MERGEABLE | `cursor/rn-integration-baseline-e87e` | `cursor/rn-ws-b-social-e87e` | WS-B: Compose, profile posts, follow, edit profile |
| #24 | MERGEABLE | `cursor/rn-integration-baseline-e87e` | `cursor/rn-ws-c-student-e87e` | WS-C: Discover search, flea detail, timetable, courses |
| #25 | MERGEABLE | `cursor/rn-integration-baseline-e87e` | `cursor/rn-parity-sprint-e87e` | RN parity sprint tip: merge WS-A/B/C |
| #26 | MERGEABLE | `cursor/rn-parity-sprint-e87e` | `cursor/rn-ws-a-push-e87e` | WS-A: Bearer allowlist for /api/push-token/ + auth tests |
| #27 | MERGEABLE | `cursor/rn-parity-sprint-e87e` | `cursor/rn-ws-b-comms-e87e` | WS-B: Native DM inbox/chat + notifications |
| #28 | MERGEABLE | `cursor/rn-parity-sprint-e87e` | `cursor/rn-ws-c-market-e87e` | WS-C: Marketplace purchase/consult/trade chat |
| #29 | MERGEABLE | `cursor/rn-parity-sprint-e87e` | `cursor/rn-phase3-comms-e87e` | Phase 3 tip: push Bearer + DM/notifications + marketplace |
| #30 | MERGEABLE | `cursor/rn-phase3-comms-e87e` | `cursor/rn-ws-a-realapi-e87e` | WS-A: iPhone real-API readiness docs and smoke harness |
| #31 | MERGEABLE | `cursor/rn-phase3-comms-e87e` | `cursor/rn-ws-b-groupdm-e87e` | WS-B: Native Group DM and message requests |
| #32 | MERGEABLE | `cursor/rn-phase3-comms-e87e` | `cursor/rn-ws-c-courses-e87e` | WS-C: Course enroll, talk, and reviews |
| #33 | MERGEABLE | `cursor/rn-phase3-comms-e87e` | `cursor/rn-ws-d-migplan-e87e` | WS-D: Migration merge plan and open PR inventory |
| #34 | MERGEABLE | `cursor/rn-phase3-comms-e87e` | `cursor/rn-phase4-parity-e87e` | Phase 4 tip: real-API readiness + group DM + courses |
| #38 | MERGEABLE | `cursor/rn-phase4-parity-e87e` | `cursor/rn-phase5-parity-e87e` | Phase 5 tip: real-device CI + remaining parity + main-ready plan (`9682645`) |
| #39 | — | (DAG proof) | `cursor/rn-main-mig-candidate-e87e` | Migration DAG numbering proof only — **not** a product merge candidate |
| #40 | MERGEABLE | `cursor/rn-phase5-parity-e87e` | `cursor/rn-iphone-oneclick-e87e` | One-command iPhone live API: demo seed + Expo LAN Django (`db15159`) |

## Phase 6

| Item | Status |
|------|--------|
| Gap review | [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) — P0/P1/P2 + GO verdicts |
| Scope tip | Through Phase 5 `#38` @ `9682645` + `#40` @ `db15159` |
| Main merge | **NO-GO** until ordered #8 → JWT rebase → #4 renumber + human approval |
| App Store RN cutover | **NO-GO** (Capacitor remains live; RN stays on `.rn`) |
| Dev Build validation | **GO** to continue on `com.wasewase.app.rn` |

## Notes

- #4 CONFLICTING — renumber to `0083+` after #8 + JWT rebase
- #13 must not merge alone into shared DB (superseded by #17 decouple on RN tip)
- #8 should land first for preferred linear `0081` sponsored → `0082` JWT
- #34 Phase4 tip is parent for Phase5 readiness streams
- #38 Phase5 tip @ `9682645`; #40 one-click @ `db15159` (ancestor: Phase5)
- #39 is DAG proof only — do not treat as feature integration
- DAG candidate branch (numbering proof only): `cursor/rn-main-mig-candidate-e87e` — **not** for main merge
