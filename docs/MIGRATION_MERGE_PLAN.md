# Migration merge plan (main 統合用・実行は未承認)

調査日: Phase 5 WS-C（使い捨て DB のみ検証可。本番 DB 禁止）  
詳細: [`MAIN_INTEGRATION_CANDIDATE.md`](./MAIN_INTEGRATION_CANDIDATE.md)

## 現状 leaf（RN tip `cursor/rn-phase4-parity-e87e` / WS-C mainready）

- `app.0080_pushcampaign_timeline_post`
- `app.0082_native_refresh_token` → depends on **0080**
- **No** `0081_sponsored_*`, **No** `0083_merge` on tip
- `scripts/verify_migration_dag.py` → `DAG_OK_JWT_DECOUPLED`
- `origin/main` leaf: `0080` only (`0928635` at investigation)

## Open PR migration owners

| PR | Branch topic | Migration impact |
|----|--------------|------------------|
| #8 | sponsor ads | introduces `0081_sponsored_ad` (dep 0080) |
| #10/#15/#17/#19/#21… | native JWT stack | `0082_native_refresh_token` (dep 0080 after #17 decouple) |
| #13 | 0081 conflict resolve | **Do not merge alone into shared DB** — couples then deletes files |
| #4 | course-master OfficialClass | own `0081`–`0083` — **CONFLICTING** with #8 numbering |

## Safe main order (proposal only)

1. Land **#8** first → shared DB gets `0081` sponsored.
2. Rebase JWT tip so `0082_native_refresh_token` depends on **0081** (not 0080), then land Phase2 CSRF/#17 lineage through Phase4/#34 (or empty-merge after parallel 0081/0082-from-0080).
3. **Never** apply #13 alone then delete migration files on an already-migrated shared DB.
4. Renumber **#4** OfficialClass migrations to `0083+` **after** #8+#JWT leaves are stable; re-run disposable migrate.
5. Mobile stack (#9→#34) has **no** Django migrations beyond JWT `0082`.

## Disposable verification commands

```bash
python3 scripts/verify_migration_dag.py
# Tip:
rm -f /tmp/wase-p5-mig.sqlite3
WASE_TEST_SQLITE=/tmp/wase-p5-mig.sqlite3 python3 manage.py migrate --noinput
# Candidate DAG branch (numbering proof only):
# cursor/rn-main-mig-candidate-e87e
```

## Phase 5 WS-C results (disposable only)

| Target | Result |
|--------|--------|
| Tip migrate `/tmp/wase-p5-mig.sqlite3` | OK → leaf `0082_native_refresh_token` |
| `verify_migration_dag.py` | `DAG_OK_JWT_DECOUPLED` |
| `manage.py check` | no issues |
| Candidate `93260c9` full chain | OK → leaf `0085_official_class_search_indexes` |

**Verdict:** numbering can be linearized; **main merge not approved** until ordered PR land + human go-ahead.

## Non-negotiables

- No rewrite of applied migration history on shared/prod DBs
- No fake migrations / manual SQL on prod
- No main merge without explicit approval
