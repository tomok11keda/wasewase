# WaseWase 2.0 — Feature Parity Matrix

Tip: `cursor/rn-phase4-parity-e87e` (Phase 4 on #29)

| Area | Feature | RN status | Missing |
|------|---------|-----------|---------|
| Auth / Push | JWT + push-token Bearer | **done** | Expo Push delivery |
| Home / social | feed, detail, like, reply, compose, follow | **done** | quote/bookmark UI |
| DM 1:1 | inbox, chat, send, paging | **done** | share cards |
| DM group | create, chat, requests accept/decline | **done** | in-room invite UI, delete msg |
| Notifications | list, mark-read | **done** | rich deep links |
| Flea trades | purchase/consult/chat | **partial** | exhibit create |
| Timetable | slots + enroll sync | **done** | other-user view |
| Courses | discover, enroll, talk, reviews | **done** | OfficialClass (#4), msg delete |
| Coupons | tab | **flagged** | business |
| Orgs / settings | — | **missing** | — |
| Real API readiness | docs + smoke harness | **done** | iPhone 実機待ち |

## Bearer allowlist
`/api/v1/*`, `/api/timetable/*`, `/api/push-token/`
