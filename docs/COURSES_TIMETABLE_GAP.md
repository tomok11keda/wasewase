# Capacitor vs RN — 時間割 / 授業 gap audit

Accuracy basis: RN tip + courses-parity work (`cursor/rn-courses-parity-e87e`) vs Capacitor SPA under `frontend/`.  
Capacitor production surfaces are untouched.

Cross-links: [`RN_PARITY_MATRIX.md`](./RN_PARITY_MATRIX.md) · [`RN_RELEASE_GAP.md`](./RN_RELEASE_GAP.md) · [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md)

---

## Summary

| Area | Cap | RN | Django API | Status |
|------|-----|-----|------------|--------|
| 他ユーザーの時間割表示 | Yes | **Done** (profile tab + `/timetable/user/[userPk]`) | Yes (`GET /api/timetable/user/<pk>/`) | Parity |
| OfficialClass 関連 | No product UI | No (schema-only CreateModel) | Schema only — no ORM/API on tip | Defer until #4 product lands |
| 授業チャット投稿削除 | Yes | **Done** (confirm + soft-delete upsert) | Yes (talk message delete) | Parity |
| 履修登録・解除 + 時間割同期 | Yes | **Done** | Yes | Parity |
| 授業レビュー閲覧・投稿 | Yes | **Done** | Yes | Parity |

---

## 1. 他ユーザーの時間割表示 — implemented

| | Evidence |
|--|----------|
| **Cap** | `TimetablePage` `overrideUserPk` / profile embed / route `timetable/user/:userPk` |
| **RN** | `mobile/src/api/timetable.ts` `fetchUserTimetableSlots`; profile tabs in `mobile/app/users/[id].tsx`; dedicated `mobile/app/timetable/user/[userPk].tsx`; `TimetableReadOnlyGrid` |
| **API** | Existing `api_timetable_user_slots` + privacy (`error: private` → 404). No new endpoints. |
| **Own vs other** | Own tab titled「自分の時間割」(editable). Other surfaces badge「公開中 · 閲覧のみ」and never open slot edit. Own deep-link redirects to editable tab. |

---

## 2. OfficialClass — still deferred

Tip migrations `0083–0085` CreateModel only; Cap has no product UI. Wait for #4 product ORM + APIs.

---

## 3. 授業チャット投稿削除 — implemented

| | Evidence |
|--|----------|
| **Cap** | `deleteCourseTalkMessage` + confirm |
| **RN** | `deleteCourseTalkMessage` in `mobile/src/api/courses.ts`; long-press / 「削除」 + `Alert` confirm on `courses/talk/[roomId]`; tombstone copy; cache upsert |
| **API** | Existing soft-delete; only `is_mine` messages show delete; backend 403 for others |

---

## 4–5. Enroll sync / reviews — unchanged parity

Already done on prior tip; not regressed by this work.

---

## Remaining / next (not this PR)

- OfficialClass product after ordered #4 land
- Optional Cap flea tab on profile (out of scope here)

---

## Constraints remembered

- Do not change Capacitor production client.
- Do not rewrite migrations.
- No production API / Render / EAS / App Store operations in this workstream.
