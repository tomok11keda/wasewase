# Integration candidate status

Branch: `cursor/rn-integ-candidate-e87e`  
Base: `origin/main` (`0928635`)  
Does **not** modify open PR branches (#8/#4/#10/#13/#38–#49).

## Assembled contents

| Layer | Source | Migration / models |
|-------|--------|--------------------|
| SponsoredAd product + Cap UI | PR #8 | `0081_sponsored_ad` + ORM/API/admin |
| JWT native auth (flag default OFF) | RN tip / #49 lineage | `0082_native_refresh_token` **dep 0081** + `NativeRefreshToken` |
| OfficialClass product | PR #4 (models/API/admin/Cap sources) | Tip renumbered `0083–0085` + ORM/API |
| Drift cleanup | this candidate | ORM `Index(name=…)` pins + `0086_alter_user_options` (Meta-only, no SQL) |
| RN mobile through courses parity | tip `35ca05f` (#49) | no extra product migrations |
| **Not included** | PR #13 | — |

Linear DAG: `0080 → 0081_sponsored_ad → 0082_native_refresh_token → 0083–0085 → 0086_alter_user_options`.

## Drift classification (Task A)

| Item | Kind | Decision |
|------|------|----------|
| Calendar / attendance / meeting / JWT / org chat index renames | Cosmetic `RenameIndex` only | **Avoided DB rename** by pinning `models.Index(..., name="<existing>")` |
| `User` Meta `AlterModelOptions(options={})` | State-only (no schema SQL) | Additive **`0086`** — safe, no locks |
| SponsoredAd / OfficialClass missing ORM | Real product gap (resolved earlier) | Models landed from #8 / #4 |

`makemigrations --check --dry-run` must succeed after this tip.

## PostgreSQL verification (Task B)

- Local Docker/PG often unavailable on cloud agents → CI workflow:
  - `.github/workflows/migration-postgres.yml`
  - `scripts/verify_migration_postgres.py`
- Disposable `postgres:16` service only; host allowlist + `WASE_ALLOW_DATABASE_URL=1`.
- Refuses Render / cloud prod-looking hostnames.
- Covers fresh migrate + `0080 → tip` upgrade, index/constraint inventory, elapsed timing notes.
- **Still needed before production:** staging snapshot dry-run under load, real MEDIA/storage, collation checks.

## Flags (defaults)

- `WASE_SPONSOR_ADS_ENABLED=False`
- `WASE_NATIVE_JWT_AUTH_ENABLED=False` (SPA session/CSRF unchanged)
- `WASE_OFFICIAL_CLASS_STUDENT_UI=False`

## NOT ready for main merge

Requires human approval and staging Postgres dry-run — see `MAIN_INTEGRATION_CANDIDATE.md`.
