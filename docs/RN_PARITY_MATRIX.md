# WaseWase 2.0 — Feature Parity Matrix

Tip: `cursor/rn-phase3-comms-e87e` (Phase 3: push Bearer + DM/notifications + marketplace trades)

| Area | Feature | Django API | RN status | Missing |
|------|---------|------------|-----------|---------|
| Auth | Native JWT | `/api/v1/native/auth/*` | **done** | — |
| Push | Register/unregister FCM | `/api/push-token/` | **done** (Bearer allowlist; no real APNs send) | Expo Push wiring |
| Home | Feed/detail/like/reply/compose | `/api/v1/timeline/*` | **done** | quote/bookmark UI |
| Profiles | View/posts/follow/edit | `/api/v1/profile/*`, `/me/profile/` | **partial** | avatar multipart, follow requests |
| DM | Inbox + 1:1 chat + send + paging | `/api/v1/dm/*` | **done** | group DM, share cards, request accept UI |
| Notifications | List/unread/mark-read | `/api/v1/notifications/*` | **done** | rich deep-link map |
| Discover | Search | `/api/v1/search/` | **done** | communities board |
| Flea | Detail + purchase/consult + trade chat | `/api/v1/flea/*` | **partial** | exhibit create, payment (N/A) |
| Timetable | Slots CRUD | `/api/timetable/*` | **done** (Bearer) | other-user view |
| Courses | Discover/detail/enroll/talk/reviews | `/api/v1/courses/*` | **done** (mock-safe) | leave-talk UI, OfficialClass N/A |
| Coupons | Tab | — | **flagged** | business |
| Orgs/events | — | v1 orgs | **missing** | — |
| Settings | Privacy/linked/blocked | partial | **missing** | — |

## Bearer allowlist

`/api/v1/*`, `/api/timetable/*`, `/api/push-token/`  
Still out: `/api/dm/unread-summary/`, classic `/api/notifications/*`, `/report/*`
