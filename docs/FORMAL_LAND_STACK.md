# Formal integration land stack

Derived from integration candidate PR #51 without rewriting open PR branches.

| Step | Branch | Base | Contents |
|------|--------|------|----------|
| L1 | `cursor/integ-l1-sponsor-e87e` | `main` | SponsoredAd + `0081` (same product as #8) |
| L2 | `cursor/integ-l2-jwt-e87e` | L1 | JWT + `0082` (dep 0081), flag OFF |
| L3 | `cursor/integ-l3-official-e87e` | L2 | OfficialClass + `0083–0085`, Cap static rebuild, flag OFF |
| L4 | `cursor/integ-l4-rn-e87e` | L3 | RN through #49 + Meta-only `0086` + migration CI |

**Status (2026-12-06 CT):** L1–L4 merged to `main` (`dbd2e3e`). Production flags stay OFF. Next: RN Dev Build soak — [`RN_MINIMAL_VERIFY.md`](./RN_MINIMAL_VERIFY.md).
