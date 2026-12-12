# Native linked profiles

The existing identity model is unchanged: one credential-bearing login owns at
most two personal profiles. These are not two unrelated saved logins.

## Review sequence

1. Phase A: native JWT create/switch/delete/withdraw, atomic local session record,
   exclusive auth operations, interrupted-operation recovery. No new UI yet.
   **Status (handoff):** implemented and re-verified. Remote branch
   `codex/rn-profiles-auth` / PR #74 holds the Codex foundation; Cursor continues
   on `cursor/rn-profiles-phase-a-e87e`. SPA `/api/v1/me/linked-profiles/*` is
   untouched. Device profile mutations and live Push ownership sync stay out of A.
2. Phase B (depends on A): serialize account-scoped push registrations, cancel and
   fence stale HTTP results, discard old caches/screens and notification routes.
   **Status:** implemented on `cursor/rn-profiles-phase-b-e87e` (stacked on Phase A).
3. Phase C (depends on B): add/switch/current-profile deletion/whole-identity
   withdrawal UI with distinct confirmations.
   **Status:** implemented on `cursor/rn-profiles-phase-c-e87e` (stacked on B).

Do not run profile-changing device verification until B and C are present.
Existing SPA/Capacitor routes remain cookie-authenticated and unchanged.

## Native API

All actions require a valid access Bearer JWT and `refresh_token` owned by that
same active user, unexpired and not revoked. Missing refresh is `refresh_required`
(400); invalid, expired, replayed or foreign refresh is `invalid_refresh` (401).
This intentionally removes the old switch endpoint's unsafe missing-refresh
fallback that revoked every session. Existing successful switch responses retain
their fields. Clients must supply the current device's refresh token.

- POST `/api/v1/native/auth/profiles/create/`: `username`, `display_name`.
- POST `/api/v1/native/auth/switch-profile/`: linked target `user_id`.
- POST `/api/v1/native/auth/profiles/delete/`: current `user_id`,
  `confirmation: DELETE_PROFILE`. Requires a remaining sibling.
- POST `/api/v1/native/auth/profiles/withdraw/`: current `user_id`,
  `confirmation: DELETE_ALL_PROFILES`. Deletes the identity and all its profiles.

Create/switch/delete return a new JWT pair and `me`. Withdrawal returns
`deleted: true`, unauthenticated `me`, no pair. No Django session login occurs.
Validation, capacity enforcement, deletion, revocation of the supplied session
and issuance of its successor are transactional. Other device sessions remain
valid unless their underlying user is deleted. Existing administrator and last
organization-owner deletion protections are reused. Access JWTs remain valid
until expiry while their user remains active; clients must discard old access
material and in-flight work on transition.

## Local recovery

`wase.auth.session.v1` stores the JWT pair together. Existing installations migrate
from the two legacy keys on read. A signed-out tombstone prevents stale legacy
keys from resurrecting a session. Never log either representation.

Before sending a profile mutation, the client persists a transition marker. A
successful response is published to React only after the replacement pair is
stored. A definite 4xx rejection (except invalid-session 401) restores the prior
record; ambiguous transport/server errors and failed commits require login.
A restart with a transition marker also requires login. The client never blindly
retries a mutation: a request may have committed even when its response was lost.
After re-login, fetch the authoritative profiles before deciding what to do next.

## Validation safety

Destructive automated tests use Django's disposable test database. Never use the
running device SQLite as a test database or create/delete a device profile before
an explicit device test phase. No production service, migration of the device DB,
Firebase private key, or live push delivery is needed for these tests.

## Phase B implementation notes

### Server / Push ownership
- `DevicePushToken.token` is unique; `register_device_token` reassigns `user` on
  POST (existing Capacitor behavior). A→B→A requires a forced client POST after
  each successful `changeProfile` publish via `syncPushOwnershipForUser`.
- RN mirrors SPA `NativePushSessionSync`: bind on `me.user.id` change.

### Client request fencing
- `bumpRequestFence()` aborts the prior `AbortSignal` and increments a generation.
- `apiRequest` attaches the fence signal and rejects completed work with
  `stale_response` when the generation moved (profile publish / logout).
- `queryClient.clear()` on publish; DM room screens clear draft / optimistic
  extras when `userId` changes.

### Out of Phase B
- Profile add/switch/delete/withdraw UI and confirmation copy → Phase C
- SPA `/api/v1/me/linked-profiles/*` cookie flows remain the Capacitor path
