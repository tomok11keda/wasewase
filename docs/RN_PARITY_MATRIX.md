# WaseWase 2.0 — Feature Parity Matrix

Status: `done` | `partial` | `missing` | `flagged` | `deferred`  
Tip: `cursor/rn-parity-sprint-e87e` (WS-A + B + C on #21 baseline)

| Area | Feature | Web route | Django API | RN status | Missing | Deps | Tests |
|------|---------|-----------|------------|-----------|---------|------|-------|
| Auth | Native JWT login/restore/logout | — | `/api/v1/native/auth/*` | **done** | — | flag | JWT 32 |
| Auth | Session+CSRF SPA | `/login` | `/api/v1/auth/*` | preserved | — | — | matrix |
| Home | Timeline FlashList | `/` | `GET /api/v1/timeline/` | **done** | — | — | verify_timeline |
| Home | Post detail + replies | `/posts/:id` | detail + comments | **done** | nested UX polish | — | verify_interactions |
| Home | Like/unlike optimistic | feed/detail | `POST .../like/` | **done** | likers modal | — | verify_interactions |
| Home | Compose text + image | `/` sheet | `POST /api/v1/timeline/` multipart | **done** | org actor/quote | image-picker | verify_social |
| Home | Delete own post | detail | `DELETE .../<pk>/` | **done** | — | can_delete | verify_social |
| Profiles | View + posts list | `/users/:id` | profile + posts | **done** | flea/bookmarks tabs | — | verify_social |
| Profiles | Follow/unfollow | profile | `POST .../follow/` | **done** | follow requests inbox | — | verify_social |
| Profiles | Edit me profile | `/settings/profile` | `GET/PATCH /api/v1/me/profile/` | **partial** | avatar multipart | — | verify_social |
| Discover | Live search | `/search` | `GET /api/v1/search/` | **done** (mock+live seam) | communities board | — | verify_student_life |
| Flea | List via Discover | `/flea` | `GET /api/v1/flea/` | **partial** | exhibit/purchase/chat | deferred IA | verify_student_life |
| Flea | Item detail | `/flea/products/:pk` | `GET .../products/<pk>/` | **partial** (read-only) | trade flows | — | verify_student_life |
| Timetable | View/edit slots | `/timetable` | `/api/timetable/*` | **done** | other-user view | Bearer WS-A | verify_student_life + timetable Bearer |
| Courses | Discover/search/detail/reviews | `/courses/*` | `/api/v1/courses/*` | **partial** | enroll/talk/write review | — | verify_student_life |
| Coupons | Tab | — | — | **flagged** | business | featureFlags | — |
| DM | Inbox/rooms | `/dm/*` | `/api/v1/dm/*` | **missing** | — | — | — |
| Notifications | List | `/notifications` | `/api/v1/notifications/*` | **missing** | — | — | — |
| Push | Token | Capacitor | `/api/push-token/` | **missing** | Bearer/v1 | WS-A later | — |
| Orgs/events | — | `/orgs/*` | v1 orgs | **missing** | — | — | — |
| Settings | Privacy/linked/blocked | `/settings/*` | partial v1 | **missing** | blocked HTML | — | — |

## Bearer allowlist (WS-A)

- `/api/v1/*` (existing)
- `/api/timetable/*` (added; same CSRF rules — no global bypass)
- Still **out**: `/api/push-token/`, `/report/*`, classic HTML
