# Session log: e2e leftovers in production (2026-12-01)

Branch `design/v2-add-flows`. Nothing committed, pushed or applied.

## Found (read-only REST queries, service role)

- 20 leftover rows: 6 repair_jobs, 3 consignments, 7 device_units, 4 sf_orders. None carries money: no sale, no paid part or payout, no `ucom_cash_sources` row. The full list is in `docs/pos/plan-e2e-test-data-cleanup-2026-12-01.md`.
- Causes confirmed:
  - `ucom_cash_guard_source()` refuses every DELETE once the epoch is set. The epoch was set on 2026-10-10.
  - The consignments → device_units → sf_orders chain is `on delete restrict`.
  - New: the teardown had no consignments step at all.
- `.env.local`'s `SUPABASE_SERVICE_ROLE_KEY` is a legacy JWT, not `sb_secret_`. REST needs `Authorization: Bearer` as well as `apikey`.
- `sf_dealer_entries` does not exist in production. Migration 20261125150000 has not been applied.

## Decision (owner)

A + T1 + T2, as defined in the plan doc.

## Changed

- `supabase/migrations/20261201090000_cash_guard_e2e_purge.sql`: copies the guard body from 20261009090327 and adds one early branch. A DELETE goes through only for the service role, on a `ZZTEST` row with no money.
- `supabase/tests/database/05_cash_guard_e2e_purge.test.sql`: 7 pgTAP assertions.
- `tests/e2e/global-teardown.ts`: repair_jobs are now deleted with the service role, a consignments step is added, and sf_orders match `%TEST-SF%`.
- `TEST-SF-` becomes `ZZTEST-SF-` in `redesign-write`, `sf` and `stock-staff` specs.
- `SKIP_MONEY_WRITES` in `repairs-helpers.ts` gates 14 tests across close-day, consignments, expenses, pos, redesign-write (W1, W7), repairs, report and sf. They are skipped unless `E2E_ALLOW_MONEY_WRITES=1`.

## Verified

- `tsc --noEmit` and `eslint tests/e2e` pass. `playwright test --list` parses 64 tests.
- **Not run:** pgTAP. There is no Docker on this machine, so CI must run it.
- **Not run:** the e2e suite with the new teardown. It needs the migration applied first.

## Open (R0, each needs owner approval)

1. Apply the migration by hand in the SQL editor (ADR 0008), not on a deploy day. Then read `prosrc` back and compare it with the file.
2. Delete the 20 rows listed in the plan, or re-run the teardown. Expected counts: 3, 7, 4 and 6.
