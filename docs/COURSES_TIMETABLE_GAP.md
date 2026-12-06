# Capacitor vs RN — 時間割 / 授業 gap audit

Accuracy basis: RN tip `37fd9cf` (`cursor/rn-tabs-flea-parity-e87e`) vs Capacitor SPA under `frontend/`.  
No product code changed in this audit. Capacitor production surfaces are untouched.

Cross-links: [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) · [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md)

---

## Summary

| Area | Cap | RN tip | Django API | Next? |
|------|-----|--------|------------|-------|
| 他ユーザーの時間割表示 | Yes | **Missing** | Yes (`GET /api/timetable/user/<pk>/`) | **#1 next** |
| OfficialClass 関連 | No product UI | No (schema-only CreateModel) | Schema only — no ORM/API on tip | Defer until #4 product lands |
| 授業チャット投稿削除 | Yes | **Missing** | Yes (talk message delete) | **#2 next** |
| 履修登録・解除 + 時間割同期 | Yes | **Done** (detail enroll/unenroll + invalidate slots) | Yes | Parity OK |
| 授業レビュー閲覧・投稿 | Yes | **Done** | Yes | Parity OK |

---

## 1. 他ユーザーの時間割表示

| | Evidence |
|--|----------|
| **Cap** | `frontend/src/pages/TimetablePage.tsx` (`overrideUserPk` / `fetchUserSlots`); `frontend/src/features/timetable/api.ts`; profile embed `ProfileTimetableEmbed` in `frontend/src/pages/ProfilePage.tsx`; route `timetable/user/:userPk` in `frontend/src/App.tsx` |
| **RN** | `mobile/src/api/timetable.ts` — own `/slots/` only; `mobile/app/users/[id].tsx` — no timetable tab/link |
| **API** | `api_timetable_user_slots` + privacy `can_view_timetable_for`; Bearer allowlist already includes `/api/timetable/*` |
| **Value** | High — social discovery from profiles |
| **Difficulty** | Medium — reuse own grid read-only + profile entry + private/404 UX |

---

## 2. OfficialClass

| | Evidence |
|--|----------|
| **Cap** | No OfficialClass client usage in SPA |
| **RN** | No screens/API clients |
| **API / models** | Tip migrations `0083–0085` CreateModel/indexes only; **no** `OfficialClass` in `app/models.py`; no URL routes |
| **Value** | High once shipped (catalog quality); **zero shippable value today** |
| **Difficulty** | High / blocked on #4 product ORM + APIs + search UX |

Do not treat tip schema as product parity for OfficialClass.

---

## 3. 授業チャット投稿削除

| | Evidence |
|--|----------|
| **Cap** | `deleteCourseTalkMessage` in `frontend/src/features/courses/api.ts`; `CourseTalkPage.tsx` `onDelete` |
| **RN** | `mobile/src/api/courses.ts` + `mobile/app/courses/talk/[roomId].tsx` — list/send only |
| **API** | `POST /api/v1/courses/talk/<room>/messages/<msg>/delete/` (`app/course_chat_api_views.py`) |
| **Value** | Medium — mistake recovery / hygiene |
| **Difficulty** | Low–Medium — Cap client pattern is drop-in |

---

## 4. 履修登録・解除と時間割同期

| | Evidence |
|--|----------|
| **Cap** | Enroll via timetable `CourseAddSheet`; unenroll on course detail; refreshes grid |
| **RN** | Enroll/unenroll on `mobile/app/courses/[id].tsx`; invalidates `timetableSlots` |
| **API** | `/api/v1/courses/.../enroll/` + `/unenroll/` write enrollment + timetable slots |
| **Status** | **Parity** — entry UX differs (sheet vs detail); same backend sync |

---

## 5. 授業レビュー閲覧・投稿

| | Evidence |
|--|----------|
| **Cap** | `fetchReviews` / `submitReview` on course detail |
| **RN** | `fetchCourseReviews` / `postCourseReview` on `mobile/app/courses/[id].tsx` |
| **API** | `GET\|POST /api/v1/courses/offerings/<pk>/reviews/` |
| **Status** | **Parity** |

---

## Recommended next implementations (docs-only recommendation)

1. **他ユーザーの時間割表示** — highest remaining student value; API + Cap UX already exist; Bearer path ready. Work: `fetchUserSlots(userPk)`, read-only grid, profile → timetable navigation, privacy/404.
2. **授業チャット投稿削除** — smallest shippable gap; wire delete API + long-press/menu on talk room.

**Defer:** OfficialClass product until ordered #4 land brings models + APIs (Cap has nothing to mirror yet).

---

## Constraints remembered

- Do not change Capacitor production client in this workstream.
- Do not implement these features in the audit PR — recommendation only.
