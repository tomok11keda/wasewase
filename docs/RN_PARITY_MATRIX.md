# WaseWase 2.0 — Feature Parity Matrix

Status legend: `done` | `partial` | `missing` | `flagged` | `deferred`

Local/test only. Production Capacitor app remains authoritative until cutover.

| Area | Feature | Web route | Django API | RN status | Missing | Deps | Tests |
|------|---------|-----------|------------|-----------|---------|------|-------|
| Home | Timeline feed | `/` | `GET /api/v1/timeline/` | **done** (FlashList + infinite) | compose | JWT Bearer | verify_timeline |
| Home | Post detail | `/posts/:id` | `GET /api/v1/timeline/<pk>/` | **done** | quote/bookmark UI | — | verify_interactions |
| Home | Like/unlike | feed/detail | `POST .../like/` | **done** (optimistic) | likers modal | auth | verify_interactions |
| Home | Comments/replies | `/posts/:id` | `POST .../comments/` | **done** | delete comment | auth | verify_interactions |
| Home | Compose | `/` sheet | `POST /api/v1/timeline/` | missing | multipart images | media | — |
| Home | Bookmark/quote/visibility | detail | v1 endpoints | missing | — | — | — |
| Discover | Search hub | `/search` | `GET /api/v1/search/` | partial (mock) | live wire | — | — |
| Discover | Communities | `/communities` | v1 communities | missing | — | — | — |
| Timetable | Own/other | `/timetable` | `/api/timetable/*` (**not v1**) | placeholder | Bearer adapt or v1 | backend WS-A | — |
| Courses | Discover/detail/talk | `/courses/*` | `/api/v1/courses/*` | placeholder | full UI | — | — |
| Flea | Feed/detail/trade | `/flea/*` | `/api/v1/flea/*` | deferred (may move into Discover) | — | coupons flagged | — |
| Coupons | Tab | — | — | **flagged** preview | business rules | featureFlags | — |
| Profiles | View | `/users/:id` | `GET /api/v1/profile/<pk>/` | **partial** (view) | follow/posts tabs | — | verify_interactions |
| Profiles | Follow/block | profile | `POST .../follow\|block/` | missing | — | — | — |
| DM | Inbox/rooms | `/dm/*` | `/api/v1/dm/*` | missing | push badge | — | — |
| Notifications | List/read | `/notifications` | `/api/v1/notifications/*` | missing | — | — | — |
| Push | Token register | Capacitor | `/api/push-token/` (**not v1**) | missing | Bearer/v1 | WS-A | — |
| Orgs/events | Profiles/events | `/orgs/*` | `/api/v1/organizations/*` | missing | — | — | — |
| Settings | Privacy/linked | `/settings/*` | `/api/v1/me/*` | missing | blocked list v1 | — | — |
| Auth | Native JWT | — | `/api/v1/native/auth/*` | **done** | — | flag | JWT suite 32 |
| Auth | Session+CSRF SPA | `/login` | `/api/v1/auth/*` | preserved backend | — | — | matrix |

## Non-v1 blockers for Bearer RN

- `/api/timetable/*`
- `/api/push-token/`
- `/report/<type>/<id>/`
- Classic blocked-users HTML
