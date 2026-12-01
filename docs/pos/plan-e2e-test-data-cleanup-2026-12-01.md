# Plan: remove e2e test data from production and stop new leftovers (2026-12-01)

Status: **proposal, waiting for the owner's decision.** Nothing has been written to production.

`tests/e2e` runs against production (ADR 0008, `docs/pos/testing-database.md`). Since the cash book opened on 2026-10-10, `global-teardown.ts` can no longer delete what the write specs create. Every write run leaves rows that shop staff can see.

## 1. Leftover rows (read-only REST query, service role, 2026-12-01)

Every row below was created on 2026-12-01 between 03:55 and 04:22 UTC.

**repair_jobs** (6). `customer_name like 'ZZTEST%'`. All have `sale_id` null, `part_cost` null, `part_paid_at` null, and no `ucom_cash_sources` row.

| id | status | quoted_price |
|---|---|---|
| 17ed97c7-e347-4561-a49a-7d95533549e7 | pending | 500 |
| 7e75b16b-46f5-4932-b4fe-862ef05da82f | ready | 500 |
| 7f6ca343-2100-4667-93aa-99bfc932699c | pending | 500 |
| 565a905b-fbcb-47ba-b7d2-218c03105da0 | pending | 500 |
| 2378623d-ec1b-42be-854f-804184106c4c | pending | 500 |
| 90423123-037b-4662-9892-28819d87476f | in_progress | 450 |

**consignments** (3). `counterparty_name like 'ZZTEST%'`. All have `sale_id` null, `paid_at` null, `payout_method` null, and no `ucom_cash_sources` row.

| id | direction | status | device_unit_id |
|---|---|---|---|
| a6d025c9-4447-441b-9b41-ffee6843dbe6 | out | reported_sold (partner_share 200) | 7baba000-… |
| e49b04f3-7ade-45c0-80dd-fb9537b1999f | out | returned | 6724eac7-… |
| d401bcee-71bb-468d-83a3-8368320b377b | in | returned | 6880fa2a-… |

**device_units** (7). `model_name like 'ZZTEST%'`. No `sale_items` and no `sf_commission_receipts` reference them.

| id | model_name | acquisition | status | sf_order_id |
|---|---|---|---|---|
| 7baba000-f0bf-41a3-832f-f4ecf3d54184 | ZZTEST-CONS-OUT-…-26 | purchased | sold | — |
| 6724eac7-97f8-4ed5-b6da-298404125da2 | ZZTEST-CONS-OUT-RETURN-…-526 | purchased | in_stock | — |
| 6880fa2a-3643-466c-a107-54277d48dc3e | ZZTEST-CONS-IN-RETURN-…-526 | consigned_in | returned | — |
| 5502073a-e40b-421e-a286-18581373d37d | ZZTEST-SFDLG-…-116 | sf_credit | in_stock | f5ddfdd2-… |
| adf8d79b-c974-4176-bb6b-10c53441d766 | ZZTEST-SF-…-755 | sf_credit | financed | 640a899a-… |
| a6c976ca-cf52-48fa-9e31-cdc433e1795b | ZZTEST-SF-…-644 | sf_credit | financed | 57000e6e-… |
| 4ecfb6bc-d1d7-4b1c-97f0-40d649c7c572 | ZZTEST-SF-…-489 | sf_credit | in_stock | 04c78d92-… |

**sf_orders** (4). `order_no like 'TEST-SF%'`.

| id | order_no |
|---|---|
| f5ddfdd2-14ed-40ce-b85c-04e879ce0bc2 | TEST-SF-1796098860776-116 |
| 640a899a-5e66-4872-ac51-7c713fdd4d3c | TEST-SF-1796098874244-755 |
| 57000e6e-66e4-45b1-9710-15f9b9d9388f | TEST-SF-1796098884735-644 |
| 04c78d92-110d-4f08-9eef-a67f2b3fe9cd | TEST-SF-1796098901716-489 |

**Zero rows** in the other places a test could leave money: `sales` with `note like '%ZZTEST%'`, `sale_items` with `name_snapshot like '%ZZTEST%'`, `products` named `ZZTEST%`, `expenses` and `shop_income` named `%ZZ%`, and `ucom_cash_sources` for any id above. `sf_dealer_entries` does not exist in production yet.

**Conclusion: none of the 20 rows carries money.**

## 2. Causes (checked against the code)

1. **The cash guard refuses every DELETE.** `ucom_cash_guard_source()` (latest definition in `20261009090327_daily_cash_allocations.sql`, around line 305) raises `ใช้รายการแก้ไขพร้อมเหตุผลแทนการลบประวัติเงิน` on any DELETE once `ucom_cash_book.epoch` is set. Production's epoch was set on 2026-10-10. The trigger `a_ucom_cash_source_guard` sits on `sales`, `sale_items`, `expenses`, `shop_income`, `repair_jobs` and `consignments` (`20261007104638_cash_source_guards.sql:55`). It does not check whether the row carries money.
2. **A foreign key blocks the rest.** `consignments.device_unit_id → device_units` and `device_units.sf_order_id → sf_orders` are both `on delete restrict`. `device_units` and `sf_orders` have no delete triggers. They are blocked only because the consignments cannot be deleted (cause 1).
3. **New: the teardown never deletes `consignments`.** `global-teardown.ts` has no step for that table. Even without the guard, the consignment devices would stay behind because of cause 2.
4. **Abandoning a repair job is also refused** until `20261125120000_rpc_audit_fixes.sql` is applied (runbook `docs/pos/apply-2026-11-25-migrations.md`). Abandoning only hides the jobs. It does not remove them.

Two constraints shape the fix:

- **No `supabase db push`.** Production's migration history is shared with DailyGold (ADR 0008). Any SQL is applied by hand in the SQL editor, the same way as the 2026-11-25 runbook.
- **No trigger may be disabled.** That rules out `session_replication_role` and `alter table … disable trigger`. Deleting the two guarded tables therefore needs a change to the guard itself.

## 3. Options to clear the current rows (design fork)

### A. Narrow exemption in the guard plus a service-role delete — **recommended**

Add one early branch to `ucom_cash_guard_source()`. Everything else stays byte-for-byte the same. The branch lets a DELETE through only when **all** of these hold:

- `auth.role() = 'service_role'`. Staff and the owner keep the exception, because their JWT role is `authenticated`.
- The row carries the test marker: `repair_jobs.customer_name like 'ZZTEST%'` or `consignments.counterparty_name like 'ZZTEST%'`.
- The row carries no money. For a repair job: `sale_id`, `part_paid_at` and `part_cost` are null. For a consignment: `sale_id`, `paid_at` and `payout_method` are null. In both cases there is no `ucom_cash_sources` row.

A delete of a real row, a row with money, or a delete from the app keeps the exact error it raises today.

Then delete in one transaction, in this order: consignments (3), device_units (7), sf_orders (4), repair_jobs (6). Any unexpected FK fails the whole transaction.

- Pros: real money history stays guarded. The teardown can reuse the same rule on every future run. The rule is one condition and easy to review.
- Cons: a new migration on the cash guard. The file must copy the full current function body (a `create or replace` with the same signature, so no overload trap). It is applied by hand under ADR 0008. It also adds a test-only path to production code, and that path needs a pgTAP test.

### B. Hide the rows instead of deleting them

Apply the 2026-11-25 migrations, abandon the 6 repair jobs through `rpc_set_repair_status`, and move the in-stock devices to a terminal status.

- Pros: no guard change.
- Cons: the rows stay in history and reports. The SF devices need `written_off`, which affects SF stock and cost reports. The next run adds more rows. **Not recommended**, except as a stop-gap if A cannot be applied soon.

### C. Leave the rows and filter `ZZTEST` out of the UI

- Cons: puts test logic in app code, and the residue keeps growing. **Not recommended.**

## 4. Options to stop new leftovers (approve together with section 3)

### T1. Fix the teardown — **recommended, needs A**

In `global-teardown.ts`:

- Delete the guarded tables with `supabaseAdmin`, the service role that A's exemption requires. The order becomes: sales, repair_jobs, **consignments (new step, `counterparty_name like 'ZZTEST%'`)**, sf_commission_receipts, device_units, sf_orders, products.
- Make the markers one rule. Use `ZZTEST` everywhere, and rename `TEST-SF-…` order numbers to `ZZTEST-SF-…` in `sf.spec.ts` so that every marker starts with `ZZTEST`. Until old rows are gone, the teardown also matches `TEST-SF%`.

### T2. Keep money-writing specs away from production — **recommended alongside T1**

A test that closes a repair into a bill or checks out at the POS writes `sales`. Under A, those rows can never be deleted, by design.

- Gate those specs behind `E2E_ALLOW_MONEY_WRITES=1`, which is off by default. When the gate is off, those specs call `test.skip` with a reason. The specs to gate are the repair close-to-bill step, `pos.spec.ts` checkout, `offline.spec.ts` top-up bills, and `expenses.spec.ts`.
- The long-term fix is to run write specs against a local Supabase (`docs/pos/testing-database.md`). That is a separate piece of work and is not part of this plan.

## 5. Order of work after approval

1. Write migration `supabase/migrations/2026120xxxxxxx_cash_guard_e2e_purge.sql` (A) and a pgTAP test that covers these cases:
   - A ZZTEST row with no money, deleted by the service role, is removed.
   - A ZZTEST row with `part_paid_at` set is refused.
   - A real row deleted by the service role is refused.
   - A ZZTEST row deleted by an `authenticated` user is refused.

   R2. Nothing is applied at this step.
2. Change `global-teardown.ts` and `sf.spec.ts` (T1) and gate the money specs (T2). R2.
3. **R0, owner approval:** apply the migration in the SQL editor under ADR 0008. Not on a deploy day. Before, or together with, the 2026-11-25 runbook, since neither touches the other's functions. Read `prosrc` back afterwards and compare it with the file.
4. **R0, owner approval with the row list from section 1:** run the cleanup transaction and print the counts. Expected: 3, 7, 4 and 6.
5. Re-run the write specs once and confirm the teardown exits with no error and leaves 0 `ZZTEST` rows.

## Decision

2026-12-01, owner: **A + T1 + T2.** Steps 1–2 (code, R2) proceed now. Steps 3–4 (apply and delete) each need their own approval, and the apply date is not set yet.
