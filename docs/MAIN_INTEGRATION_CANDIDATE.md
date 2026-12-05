# Main integration candidate (Phase 6 WS-A)

Phase 6 base: PR **#40** tip `db15159` (`cursor/rn-iphone-oneclick-e87e`).  
DAG proof branch: `cursor/rn-phase6-mig-e87e` (schema/DAG only — not a product merge of #8/#4).  
`origin/main` leaf remains `app.0080_pushcampaign_timeline_post`.

**Safety verdict: NOT ready to merge to main yet.** Migrations can be linearized safely on disposable DBs; product merge still needs an explicit, ordered PR land with human approval. Do not solo-merge #13. Do not rewrite applied migration history on shared/prod DBs.

### Phase 6 linear chain (assembled on this tip)

```
0080_pushcampaign_timeline_post
  → 0081_sponsored_ad                    (#8)
  → 0082_native_refresh_token            (JWT; dep 0081, not 0080)
  → 0083_official_course_master          (#4 renumbered)
  → 0084_official_class_import_history
  → 0085_official_class_search_indexes   ← leaf
```

Verify: `python3 scripts/verify_migration_dag.py` → `DAG_OK_PHASE6_LINEAR_0085`.  
Details: `docs/MIG_CANDIDATE_README.md`.

---

## Prior notes (Phase 5 WS-C)

Investigation tip: `cursor/rn-ws-c-mainready-e87e` @ `e13f647` (Phase 4 parity).

**PR #39** (`cursor/rn-main-mig-candidate-e87e`) was the Phase 5 **migration DAG proof only** — not the Phase 5 product tip (`#38` / `cursor/rn-phase5-parity-e87e`). Phase 6 re-applies the same linearization on #40.

---

## Dependency graph (008x)

```
main / shared leaf
  0080_pushcampaign_timeline_post
       │
       ├──────────────┬──────────────────────┐
       ▼              ▼                      ▼
 #8 0081_sponsored_ad   JWT tip 0082_native_refresh_token   #4 0081_official_course_master
       │              (dep 0080 after #17)                   │
       │                                                     ▼
       │                                              #4 0082_official_class_import_history
       │                                                     │
       │                                                     ▼
       │                                              #4 0083_official_class_search_indexes
       │
 #13 (DO NOT land alone): renames JWT→0082, adds 0081_sponsored_ad + 0083_merge,
 then later #17 DELETES 0081_sponsored_ad + 0083_merge from the JWT lineage.
```

### Numbering collisions

| Number | Owners | Status |
|--------|--------|--------|
| `0081` | #8 `sponsored_ad` · #10 originally `native_refresh_token` · #4 `official_course_master` | **triple collision** on filename |
| `0082` | tip/JWT `native_refresh_token` (dep 0080) · #4 `official_class_import_history` · #13 JWT after rename | collision tip vs #4 |
| `0083` | #13 empty merge · #4 `official_class_search_indexes` | collision if both land |

RN Phase 0–4 tip already carries decoupled JWT `0082` (dep **0080** only). No `0081_sponsored_*`, no `0083_merge`.

---

## Exact safe merge order (proposal)

1. **Land #8** (`0081_sponsored_ad` dep 0080) onto `main` first. Shared DB gains sponsored schema only.
2. **Rebase JWT 0082 onto #8’s 0081** (see below), then land the JWT / Phase2 CSRF / RN stack (#10→#17→…→Phase4 tip / #34) so `0082_native_refresh_token` depends on **0081**, not 0080.
3. **Supersede / close #13 without applying it alone** to any shared DB (see why below).
4. **Renumber #4** OfficialClass chain to `0083+` **after** #8+#JWT leaves are stable; re-open/rebase #4; disposable migrate; then land.
5. Mobile-only PRs (#9/#11/#16/#18/#20…) add **no** further Django migrations beyond JWT `0082`.

### Alternative (also safe, slightly messier)

If JWT tip lands **before** #8 without rebasing:

- Keep tip `0082` dep **0080** and #8 `0081` dep **0080** as parallel leaves.
- Add a **new empty merge** `0083_merge_sponsored_ad_native_jwt` depending on both.
- Still renumber #4 to `0084+` after that merge exists.
- Do **not** use #13’s historical delete path on a DB that already applied #13’s files.

Preferred path remains **linear #8 → rebase JWT → #4 renumbered**.

---

## How to rebase JWT `0082` onto #8’s `0081`

On a JWT/RN tip branch **after** #8 is on the integration base (or cherry-picked):

```bash
# 1. Ensure 0081_sponsored_ad.py from #8 is present (dep 0080).
# 2. Edit app/migrations/0082_native_refresh_token.py:
#      dependencies = [
#          ("app", "0081_sponsored_ad"),   # was 0080_pushcampaign_timeline_post
#          migrations.swappable_dependency(settings.AUTH_USER_MODEL),
#      ]
# 3. Disposable only:
rm -f /tmp/wase-jwt-rebase.sqlite3
WASE_TEST_SQLITE=/tmp/wase-jwt-rebase.sqlite3 python3 manage.py migrate --noinput
python3 scripts/verify_migration_dag.py   # update asserts if checking post-rebase graph
```

Rules:

- Only change the **dependency list** of unapplied `0082` (or rebase before any shared DB applies tip’s 0082).
- Never rename/delete `0082_native_refresh_token` after a shared DB has applied it.
- If a disposable DB already applied tip `0082` dep 0080, throw that DB away; do not fake `django_migrations` rows.

Proven on candidate branch `cursor/rn-main-mig-candidate-e87e` (DAG-only assembly).

---

## How to renumber #4 to `0083+` AFTER #8+#JWT

After linear leaf is `0082_native_refresh_token` (dep 0081):

| Old (#4 branch) | New | New dependency |
|-----------------|-----|----------------|
| `0081_official_course_master` | `0083_official_course_master` | `0082_native_refresh_token` |
| `0082_official_class_import_history` | `0084_official_class_import_history` | `0083_official_course_master` |
| `0083_official_class_search_indexes` | `0085_official_class_search_indexes` | `0084_official_class_import_history` |

Steps:

1. Rebase `cursor/course-master-pilot-e87e` onto post-#8+#JWT base (or recreate migration files as above).
2. Rename files + update `dependencies` only — do not invent fake merge migrations that delete #4 history on shared DBs.
3. Disposable migrate full chain; then open a fresh mergeable PR (current #4 is CONFLICTING).

If using the parallel-leaf+empty-merge alternative, start #4 at **0084+** instead.

---

## Why #13 must not land alone

PR #13 (`cursor/migration-0081-resolve-e87e`) on top of #10:

- Renames JWT `0081_native_refresh_token` → `0082_native_refresh_token`
- Copies in `0081_sponsored_ad`
- Adds empty `0083_merge_sponsored_ad_native_jwt`

Later **#17** (`95d567e`) **deletes** `0081_sponsored_ad` and `0083_merge` so JWT no longer couples to sponsor schema.

If #13 is merged/applied on a **shared** DB, then a follow-up that removes those migration files lands:

- `django_migrations` still records `0081_sponsored_ad` / `0083_merge`
- Code tree no longer contains them → loader inconsistencies / deploy breakage
- Rewriting applied history on shared DBs is forbidden

#13 is only safe as an **unapplied** intermediate in a private tip that #17 already superseded. The RN tip already includes that supersession. **Close or supersede #13; do not solo-merge it to main.**

---

## Rollback steps

| Stage | Rollback |
|-------|----------|
| Before any main merge | Delete disposable SQLite files; reset candidate branches; no shared impact |
| After #8 only on main (before JWT) | Revert #8 PR on main **before** production migrate, or restore DB snapshot taken pre-migrate. Do not delete `0081_sponsored_ad.py` after apply |
| After #8+#JWT on main | Prefer forward-fix. Snapshot/restore only with ops approval. Never delete applied migration modules |
| After #4 renumbered lands | Same: revert commit only if never migrated on shared DB; otherwise restore snapshot |
| If someone applied #13 on shared DB | Stop. Do **not** delete migration files. Keep modules matching `django_migrations`, or restore pre-#13 snapshot. Escalate — do not “fix” with fake rows |

Always snapshot shared DB before production migrate. Prefer feature flags (`WASE_NATIVE_JWT_AUTH_ENABLED=0`) over schema rollback for JWT auth behavior.

---

## Web session / CSRF compatibility notes

Landing JWT + RN tip does **not** weaken SPA session auth:

- `NativeBearerCsrfExemptMiddleware` skips CSRF **only** for cookie-less requests with a **cryptographically valid** access JWT on an explicit allowlist (`/api/v1/...`, `/api/timetable/*`, `/api/push-token/`, …).
- Session-cookie browsers **always** keep CSRF, even if a Bearer header is present (junk or valid).
- Session user wins over Bearer when both are present.
- Invalid Bearer on cookie-less native API paths → hard 401 (no anonymous fallthrough).
- Flag default: `WASE_NATIVE_JWT_AUTH_ENABLED` off → SPA path unchanged.
- Covered by `app/test_native_bearer_security_matrix.py` and push-token Bearer tests.

Sponsor ads (#8) and OfficialClass (#4) are orthogonal to CSRF; ensure their write APIs continue to enforce session CSRF for cookie clients.

---

## Disposable verification results (this workstream)

### Phase 6 (`cursor/rn-phase6-mig-e87e` on #40 `db15159`)

```text
python3 scripts/verify_migration_dag.py → DAG_OK_PHASE6_LINEAR_0085
  APP_LEAVES = [('app', '0085_official_class_search_indexes')]
  0082 parents include 0081_sponsored_ad (not 0080)

# Fresh
rm -f /tmp/wase-p6-fresh.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-fresh.sqlite3 python3 manage.py migrate --noinput
→ OK through 0085

# Upgrade from main-like 0080
rm -f /tmp/wase-p6-upgrade.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate app 0080_pushcampaign_timeline_post --noinput
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate --noinput
→ OK applies 0081–0085
```

### Prior: Tip (`cursor/rn-ws-c-mainready-e87e` / Phase4 `e13f647`)

```text
WASE_TEST_SQLITE=/tmp/wase-p5-mig.sqlite3  (also DATABASE_PATH)
migrate → OK through app.0080 + app.0082_native_refresh_token
showmigrations: [X] 0080, [X] 0082  (no 0081)
python3 scripts/verify_migration_dag.py → DAG_OK_JWT_DECOUPLED (pre–Phase 6 asserts)
python3 manage.py check → no issues
```

### Prior: Candidate assembly (`cursor/rn-main-mig-candidate-e87e` @ `93260c9`)

Migration-only linearization (not a full product merge of #8/#4 models/UI):

```text
0080 → 0081_sponsored_ad → 0082_native_refresh_token(dep 0081)
    → 0083_official_course_master → 0084_official_class_import_history
    → 0085_official_class_search_indexes
migrate on /tmp/wase-p5-candidate.sqlite3 → OK (all applied)
APP_LEAVES = [('app', '0085_official_class_search_indexes')]
manage.py check → no issues
```

See `docs/MIG_CANDIDATE_README.md`.

---

## Candidate branch

| Item | Value |
|------|-------|
| Created? | **Yes** — DAG proof only |
| Branch | `cursor/rn-phase6-mig-e87e` |
| Base | PR #40 `db15159` |
| Prior Phase 5 proof | `cursor/rn-main-mig-candidate-e87e` @ `93260c9` |
| Safe to merge main? | **No** — use as numbering proof; land #8/#JWT/#4 via ordered PRs |

---

## Cross-links

- `docs/MIG_CANDIDATE_README.md` — Phase 6 verify commands
- `docs/MIGRATION_MERGE_PLAN.md` — shorter merge checklist
- `docs/PR_INVENTORY.md` — open PR table
- `scripts/verify_migration_dag.py` — Phase 6 linear leaf 0085 asserts
