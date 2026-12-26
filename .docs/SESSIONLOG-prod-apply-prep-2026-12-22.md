# Session log: production readiness check and apply scripts (2026-12-22)

Branch `chore/e2e-test-data-cleanup`. Applied to production by the owner. Committed to PR #23.

## Found (read-only selects in the production SQL editor)

- Migrations `20261125090000`, `20261125120000`, `20261125150000` and `20261201090000` are not in production. The app deployed from `main` on 2026-11-25 already expects the first three.
- Preflight is clean: all 8 functions to be replaced match the repo, 0 conflicting SF devices, 0 NaN values, 0 bad `sold_at`.
- All 20 test rows are still there (3 consignments, 7 devices, 4 SF orders, 6 repair jobs).
- The only two financed phones are test rows (6,000 THB). Migration 3's backfill would credit them, and dealer entries cannot be deleted. The test data must go first.
- No sale has `sold_at` in the last 48 hours. The owner should confirm whether that is expected.

## Changed

- `docs/pos/apply-2026-12-22/`: backup script, preflight, purge guard, test-data delete, three migration wrappers, readback.
- `docs/pos/apply-2026-11-25-migrations.md`: revised order that points to those files.

## Verified

- The four embedded migrations are identical to their source files.
- The PowerShell script parses, and stops on a wrong project or a missing `pg_dump`.

- Rehearsed on a temporary local PostgreSQL 17.12 (since removed) with the 34 migrations up to `20261017090000` and the 20 test rows under their real ids:
  - Steps 1 to 7 pass, all 42 readback rows are true, and the non-test rows survive.
  - The scripts stop and change nothing when: delete runs before the purge guard, an unlisted test row exists, migration 3 runs before 2, test data is still there, a migration runs twice, or a function has drifted.
  - The backup script's dump restores with the same row and function counts. A failed dump no longer leaves an empty file.
- PostgreSQL 17.12 program files were installed with winget (`--extract-only`: no service, no database).

- The owner took the production backup `ucom-before-apply-20261222-103514.dump` (523,041 bytes, SHA-256 `a4460dc5…acb51`). It restores locally; the only error is the `profiles` link to `auth.users`, because login accounts are not in the dump.
- `apply.ps1` ran all steps on that restored copy: preflight 12/12, readback 42/42. Sales, sale items and expenses are unchanged. The local copy has been removed.
- Usage: all sales were created on 2026-09-30 (the legacy import) and the latest `sold_at` is 2026-09-29. There is no live sale, real repair job, real SF order or day closing in production.

- Applied to production by the owner with `apply.ps1`. A first report of `Finished` came from a run of the backup script, not the apply. A separate read at 11:14 (Bangkok) confirms: 4 migrations recorded, all 15 functions match the files, anon can run none of them, 3 triggers, `sf_dealer_entries` exists, 0 test repairs / consignments / SF orders, 244 devices. Sales, sale items and expenses are unchanged.

- Live site (`ucom.vercel.app`, owner account, look only): all 10 staff and owner pages load with no console error seen; no ZZTEST text on /pos, /stock, /repairs, /consignments; the dealer account opens at 0.00; the product form opens. The 2026 report equals SQL for bill count, sales total and expenses.
- Live write tests (owner account): a test repair was received and then abandoned; a test product was added with qty 5 and renamed, and qty stayed 5. SQL agrees, and sales and cash movements did not change. The owner approved removing both rows; `smoke-delete.sql` was run and left 0 repairs and the product and sale counts from before the test.
- Setup gaps seen: no top-up wallet has an opening balance, 8 active products have cost 0, 24 devices are in stock.

## Not verified

- The rehearsal used small stand-ins for Supabase's auth and storage schemas, and psql instead of the SQL editor.
- Live site: selling, closing a repair into a bill, closing the day, SF bills and consignments, the staff account, phone layout, LINE and barcode scanning were not tested.

## Open

1. Test the money steps with the first real bill, through to closing the day.
2. Dealer account opening adjustment against the latest statement (runbook section 7, owner).
3. Stock form: send `qty` only when it changed (runbook section 6).
4. Import sales from 2026-09-30 onward and recount stock before the shop goes live.
5. PR #23 is a Draft, and its migration is now in production.
