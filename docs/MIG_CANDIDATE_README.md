# Migration DAG candidate (verification only)

Branch: `cursor/rn-main-mig-candidate-e87e`

This branch proves a **linear migration numbering** for main integration. It is
**not** a product merge of PR #8 / #4 feature code (models/views/admin beyond
what already lived on the RN tip).

## Assembled chain

```
0080_pushcampaign_timeline_post
  → 0081_sponsored_ad          (#8 file, dep 0080)
  → 0082_native_refresh_token  (JWT; dep patched 0080→0081)
  → 0083_official_course_master           (#4 0081 renumbered)
  → 0084_official_class_import_history    (#4 0082 renumbered)
  → 0085_official_class_search_indexes    (#4 0083 renumbered)
```

## Disposable verify

```bash
rm -f /tmp/wase-p5-candidate.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p5-candidate.sqlite3 python3 manage.py migrate --noinput
# or: DATABASE_PATH=/tmp/wase-p5-candidate.sqlite3 ...
```

Do **not** merge this branch to main or apply to shared/prod DBs as a shortcut
for landing #8/#4. Use the order in `docs/MAIN_INTEGRATION_CANDIDATE.md`.
