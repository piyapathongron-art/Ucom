# Stock form sends qty only when it changed

Date: 2026-12-22. Follow-up to PR #9 (step 6 of `docs/pos/apply-2026-11-25-migrations.md`), possible now that migration `20261125120000` is on production.

## Problem

The product edit form always sent `qty`, with `expected_qty` only on a real qty change. Renaming a product from a form opened before a sale therefore wrote the old quantity back, with no stale check.

## Change

- New `src/app/(staff)/stock/qtyToSend.ts`: builds the qty part of the payload.
  - Edit, qty unchanged: neither `qty` nor `expected_qty`.
  - Edit, qty changed: both; `expected_qty` is the qty the form opened with.
  - New product: `qty` only.
- `useStockRowEdit.ts` uses it; the comment about waiting for the migration is gone.
- The comparison is now numeric, so typing `05` over `5` does not count as a change.

## Checked by reading

- `onSaveProduct` has one implementation, `saveProduct` in `stock/page.tsx`, passed through `StockDrawer`. It passes `undefined` for missing values, which JSON drops, so the keys never reach the RPC. No change needed there or in `types.ts`.
- `rpc_upsert_product` in the migration file: on edit, a missing `qty` keeps the current value; `qty` plus a stale `expected_qty` is refused; on create, a missing `qty` becomes 0.

## Verification

- `node "src/app/(staff)/stock/qtyToSend.check.mts"`: pass, covers the three cases.
- `npm run lint`: pass.
- `npx tsc --noEmit`: pass, after `npm ci` and `npx next typegen` in the fresh worktree (without the generated types it reports missing `PageProps`/`LayoutProps`).
- Browser, local dev server against production, two tabs, one ZZTEST product (owner approved): pass.
  - Stale form showing 5 while stock was 4: renaming kept 4.
  - Stale form showing 4 while stock was 3: saving 5 was refused with the reload message, stock stayed 3.
- The ZZTEST product was deleted afterwards (owner approved); no ZZTEST products remain.
- Seen, not changed: the edit drawer covers part of the error toast at a 1150 px wide window.
- Not tested: a real sale made while the form is open; the deployed site.

Merged to `dev` in PR #25. Not on the live site yet.
