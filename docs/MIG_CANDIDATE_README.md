# Migration DAG candidate — Phase 6 WS-A (verification only)

Branch: `cursor/rn-phase6-mig-e87e`  
Base: PR #40 tip `db15159` (`cursor/rn-iphone-oneclick-e87e`)

This branch proves a **linear migration numbering** for main integration on top of
the RN Phase 6 tip. It is **not** a product merge of PR #8 / #4 feature code
(models/views/admin beyond CreateModel ops needed for migrate).

**NOT ready for main merge.** Disposable DBs only — do not apply to shared/prod.

## Assembled chain

```
0080_pushcampaign_timeline_post          (main leaf)
  → 0081_sponsored_ad                    (#8; dep 0080)
  → 0082_native_refresh_token            (JWT; dep patched 0080→0081)
  → 0083_official_course_master          (#4 0081 renumbered)
  → 0084_official_class_import_history   (#4 0082 renumbered)
  → 0085_official_class_search_indexes   (#4 0083 renumbered)  ← leaf
```

Sources: migration bodies from `origin/cursor/rn-main-mig-candidate-e87e`
(same linearization as Phase 5 WS-C proof), re-applied on Phase 6 / #40 tip.

## Disposable verify

```bash
# DAG asserts (leaf 0085, 0082→0081)
python3 scripts/verify_migration_dag.py

# Fresh empty DB
rm -f /tmp/wase-p6-fresh.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-fresh.sqlite3 python3 manage.py migrate --noinput

# Upgrade path: main-like (through 0080) then forward 0081–0085
rm -f /tmp/wase-p6-upgrade.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate app 0080_pushcampaign_timeline_post --noinput
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate --noinput
```

Do **not** merge this branch to main or apply to shared/prod DBs as a shortcut
for landing #8/#4. Use the order in `docs/MAIN_INTEGRATION_CANDIDATE.md`.
