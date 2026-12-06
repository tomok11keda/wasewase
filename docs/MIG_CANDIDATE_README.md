# Migration DAG candidate — Phase 6 WS-A → tip refresh (verification only)

**Current facts (RN tip `37fd9cf`):** linear DAG is already present on the product tip
(`cursor/rn-tabs-flea-parity-e87e` and descendants). Historical DAG-proof branch:
`cursor/rn-phase6-mig-e87e` on PR #40 `db15159`.

This is **not** a product merge of PR #8 / #4 feature code
(models/views/admin beyond CreateModel ops needed for migrate).

**NOT ready for main merge.** Disposable DBs only — do not apply to shared/prod.

## Assembled chain (current tip)

```
0080_pushcampaign_timeline_post          (main leaf)
  → 0081_sponsored_ad                    (#8; dep 0080)
  → 0082_native_refresh_token            (JWT; **depends on 0081_sponsored_ad**)
  → 0083_official_course_master          (#4 0081 renumbered)
  → 0084_official_class_import_history   (#4 0082 renumbered)
  → 0085_official_class_search_indexes   (#4 0083 renumbered)  ← leaf
```

## Disposable verify

```bash
# DAG asserts (leaf 0085, 0082→0081_sponsored_ad)
python3 scripts/verify_migration_dag.py

# Fresh + upgrade 0080→0085 + makemigrations --check
python3 scripts/verify_migration_upgrade.py

# Manual equivalents
rm -f /tmp/wase-p6-fresh.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-fresh.sqlite3 python3 manage.py migrate --noinput

rm -f /tmp/wase-p6-upgrade.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate app 0080_pushcampaign_timeline_post --noinput
WASE_TEST_SQLITE=/tmp/wase-p6-upgrade.sqlite3 python3 manage.py migrate --noinput
```

### SQLite covered vs PostgreSQL still needed

| Covered on disposable SQLite | Still verify on disposable PostgreSQL before shared land |
|------------------------------|----------------------------------------------------------|
| Linear DAG / leaf 0085 | Concurrent index / lock behavior under load |
| Fresh migrate through 0085 | Collation / encoding parity with prod |
| Upgrade 0080 → 0085 | Staging snapshot dry-run |
| Portable `models.Index` Apply | ImageField / storage against real MEDIA |
| `makemigrations --check` drift | Any future Gin/Trigram/`RunSQL` (0081–0085 are portable today) |

Expected drift on tip: CreateModel for SponsoredAd/OfficialClass **without** matching
ORM classes in `app/models.py` (JWT `NativeRefreshToken` model exists).  
**Do not rewrite existing migrations** to silence that — land product models via #8/#4.

Do **not** merge this branch to main or apply to shared/prod DBs as a shortcut
for landing #8/#4. Use the order in `docs/MAIN_INTEGRATION_CANDIDATE.md`.
