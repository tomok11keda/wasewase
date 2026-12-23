# WaseWase 2.0 — Feature Parity Matrix

Tip: `main` @ `7ad6006` (Formal L1–L4 + profiles + release variants + JWT canary). See also [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) · [`AR_REVIEW_DEC21.md`](./AR_REVIEW_DEC21.md) · [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md).

| Area | Feature | RN status | Missing |
|------|---------|-----------|---------|
| Auth / Push | JWT + `/api/push-token/` + expo-notifications client | **done** (client) | Device FCM/APNs delivery soak; iOS Firebase for FCM token ([`RN_PUSH.md`](./RN_PUSH.md)) |
| Home / social | feed, detail, like, reply, compose, follow, bookmark, quote | **done** | — |
| DM 1:1 | inbox, chat, send, paging | **done** | share cards |
| DM group | create, chat, requests accept/decline | **done** | in-room invite UI, delete msg |
| Notifications | list, mark-read | **done** | rich deep links; prefs APIなし |
| Flea trades | purchase/consult/chat | **done** | — |
| Flea exhibit | create multipart + delete own | **done** | edit APIなし（Django未提供） |
| Timetable | slots + enroll sync + other-user view | **done** | — (see `COURSES_TIMETABLE_GAP.md`) |
| Courses | discover, enroll, talk, reviews, talk msg delete | **done** | OfficialClass (#4 schema-only; see `COURSES_TIMETABLE_GAP.md`) |
| Tabs (IA) | ホーム/見つける/時間割/授業/フリマ | **done** (prod parity) | Coupons not a student tab |
| Coupons | — | **deferred** (no student tab) | business + future tab after flea→Discover |
| Orgs | search/list/detail/posts/events/join chat | **done** | org-follow APIなし; 管理系詳細 |
| Settings | account hub, logout, avatar, block, bookmarks | **done** | mute / notif prefs / account delete APIなし |
| Real API readiness | docs + smoke + seed + CI | **done** | iPhone 実機待ち |
| GitHub Actions | `rn-ci.yml` mobile+django | **done** | — |
| Perf probe | wall-clock API timings | **done** | UI FPS 実機未測定 |

## Bearer allowlist
`/api/v1/*`, `/api/timetable/*`, `/api/push-token/`
