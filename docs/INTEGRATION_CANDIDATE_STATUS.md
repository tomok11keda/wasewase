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
| RN mobile through courses parity | tip `35ca05f` (#49) | no extra migrations |
| **Not included** | PR #13 | — |

Linear DAG: `0080 → 0081_sponsored_ad → 0082_native_refresh_token → 0083–0085`.

## Resolved vs remaining

**Resolved:** schema-only CreateModel without SponsoredAd/OfficialClass ORM (tip drift that proposed deleting those tables).

**Remaining cosmetic drift:** `makemigrations --check` may still suggest index *renames* / User Meta options (`0086_…`). Do **not** land those as a silent “fix” without review — they are naming drift, not missing product models.

## Flags (defaults)

- `WASE_SPONSOR_ADS_ENABLED=False`
- `WASE_NATIVE_JWT_AUTH_ENABLED=False` (SPA session/CSRF unchanged)
- `WASE_OFFICIAL_CLASS_STUDENT_UI=False`

## NOT ready for main merge

Requires human approval, staging Postgres dry-run, and ordered land plan — see `MAIN_INTEGRATION_CANDIDATE.md`.
