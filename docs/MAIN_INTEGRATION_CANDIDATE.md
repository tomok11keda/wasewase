# Main integration candidate (Phase 6 WS-A → tip refresh)

## Current facts (as of RN tip `37fd9cf`)

| Ref | Leaf / chain |
|-----|----------------|
| `origin/main` (`0928635`) | `0080_pushcampaign_timeline_post` only |
| RN tip `cursor/rn-tabs-flea-parity-e87e` (`37fd9cf`) | **Linear:** `0080` → `0081_sponsored_ad` → `0082_native_refresh_token` (**dep = `0081_sponsored_ad`**) → `0083–0085` OfficialClass |
| PR #8 (`57fe641`, MERGEABLE → `main`) | Adds `0081_sponsored_ad` (ops identical to tip’s 0081) + product models/views |
| PR #4 (`4c3d0a8`, CONFLICTING → `main`) | Still numbered `0081–0083` OfficialClass (ops match tip’s `0083–0085` after renumber) |
| PR #13 | Parallel-leaf merge path — **do not land alone** |

DAG proof origin: `cursor/rn-phase6-mig-e87e` / PR #41 (schema/DAG; Sponsored/Official CreateModel without full product ORM). Tip inherits that chain and adds RN product work (JWT model exists; SponsoredAd/OfficialClass **models still absent** on tip).

**Safety verdict: NOT ready to merge RN tip wholesale to main.** Tip DAG is linearized for disposable verification; product land still needs ordered PRs + human approval. Do not rewrite applied migration history on shared/prod DBs. Do not solo-merge #13.

### Current tip linear chain

```
0080_pushcampaign_timeline_post
  → 0081_sponsored_ad                    (#8 schema; tip has CreateModel only)
  → 0082_native_refresh_token            (JWT; **depends on 0081_sponsored_ad**)
  → 0083_official_course_master          (#4 renumbered; tip schema only)
  → 0084_official_class_import_history
  → 0085_official_class_search_indexes   ← leaf
```

Verify: `python3 scripts/verify_migration_dag.py` → `DAG_OK_PHASE6_LINEAR_0085`.  
Disposable fresh + upgrade: `python3 scripts/verify_migration_upgrade.py` (see that script).  
Details: `docs/MIG_CANDIDATE_README.md`.

---

## Historical notes (Phase 5 / early Phase 6 — do not treat as current tip)

> **History only.** Before Phase 6 DAG assembly, the RN JWT lineage used `0082_native_refresh_token` with **dependency `0080`** and **no** `0081_sponsored_ad` on the product tip. Open PR branches still reflect that collision landscape.

Investigation tip then: `cursor/rn-ws-c-mainready-e87e` @ `e13f647`.  
**PR #39** was an earlier DAG proof only (not Phase 5 product tip `#38`).

### Historical open-PR collision graph (still true for unmerged #8 / #4 / #13)

```
main / shared leaf
  0080_pushcampaign_timeline_post
       │
       ├──────────────┬──────────────────────┐
       ▼              ▼                      ▼
 #8 0081_sponsored_ad   (historical JWT 0082 dep 0080)   #4 0081_official_course_master
       │                                                     │
       │                                                     ▼
       │                                              #4 0082_official_class_import_history
       │                                                     │
       │                                                     ▼
       │                                              #4 0083_official_class_search_indexes
       │
 #13 (DO NOT land alone): parallel leaves + empty merge; later stacks deleted files.
```

| Number | Historical owners | Status vs **current tip** |
|--------|-------------------|---------------------------|
| `0081` | #8 sponsored · early JWT · #4 official | Tip resolved as **sponsored**; #4 still conflicting on old names |
| `0082` | historical JWT dep 0080 · #4 import history | Tip JWT **`0082` dep 0081**; #4 import → tip `0084` |
| `0083` | #13 merge · #4 indexes | Tip OfficialClass master = `0083` |

---

## Exact safe merge order (proposal) — still current

1. **Land #8** (`0081_sponsored_ad` dep 0080) onto `main` first (schema + product).
2. **Land JWT** with `0082` depending on **`0081_sponsored_ad`** (already true on RN tip — rebase/stack onto main+#8; do **not** re-introduce dep 0080).
3. **Supersede / close #13** without applying it alone to any shared DB.
4. **Rebase #4** OfficialClass to `0083–0085` after #8+#JWT leaf is stable; include product models; disposable migrate; then land.
5. Mobile-only PRs add **no** further Django migrations beyond this chain.

### Alternative (also safe, slightly messier) — historical option

If a JWT tip with `0082` dep **0080** had landed **before** #8:

- Keep parallel leaves + empty merge, renumber #4 to `0084+`.
- Prefer **not** to use this path now that the tip is already linearized.

Preferred path remains **linear #8 → JWT (dep 0081) → #4 renumbered**.

---

## How JWT `0082` was pointed at #8’s `0081` (already done on tip)

On current RN tip this edit is **already applied**. For a fresh rebase onto `main`+#8:

```bash
# 1. Ensure 0081_sponsored_ad.py from #8 is present (dep 0080).
# 2. 0082_native_refresh_token.py dependencies must include:
#      ("app", "0081_sponsored_ad"),
#      migrations.swappable_dependency(settings.AUTH_USER_MODEL),
# 3. Disposable only:
rm -f /tmp/wase-jwt-rebase.sqlite3
WASE_TEST_SQLITE=/tmp/wase-jwt-rebase.sqlite3 python3 manage.py migrate --noinput
python3 scripts/verify_migration_dag.py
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

### Tip refresh (`37fd9cf` / docs-audit branch)

```text
python3 scripts/verify_migration_dag.py → DAG_OK_PHASE6_LINEAR_0085
python3 scripts/verify_migration_upgrade.py
  → FRESH_OK, UPGRADE_OK
  → WARN_MAKE_MIGRATIONS_DRIFT (SponsoredAd/OfficialClass CreateModel without ORM)
  → OVERALL_OK_MIGRATE_WITH_MODEL_DRIFT
```

SQLite covers DAG + fresh + 0080→0085 + drift detection. PostgreSQL staging
snapshot still required before any shared land (see `docs/MIG_CANDIDATE_README.md`).

### Phase 6 (`cursor/rn-phase6-mig-e87e` on #40 `db15159`) — historical proof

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

### Prior: Tip (`cursor/rn-ws-c-mainready-e87e` / Phase4 `e13f647`) — historical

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
- `docs/COURSES_TIMETABLE_GAP.md` — Cap vs RN timetable/courses gaps (docs-only)
- `scripts/verify_migration_dag.py` — Phase 6 linear leaf 0085 asserts
- `scripts/verify_migration_upgrade.py` — fresh + 0080→0085 + makemigrations drift
