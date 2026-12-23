# Production Upgrade Plan (2026-12-22)

Architecture, file ownership, migration contracts, and acceptance criteria for the three-wave production hardening and UX/performance upgrade on branch `feat/production-upgrade` (based on `origin/main` with ADR 0028–0032 merged).

## Scope and Waves

### Wave 1 — Backend, Forward Migration, Data Layer & Security Hardening

1. **Decision Record & Plan**
   - [ADR 0033](../adr/0033-cash-handover-custodian-and-device-rebind.md): optional `custodian_id` authorization on `ucom_cash_handovers` and owner-only `rebind_device` action in `rpc_cash_execute`.
2. **Additive Forward SQL Migration** (`supabase/migrations/20261222120000_production_upgrade_p0_and_enablers.sql`)
   - **Categories RLS & `rpc_upsert_product`:** add `categories_member_read` (`for select to authenticated using (public.pos_is_member())`); preserve existing `category_id` on update when `category_id` is omitted from payload while retaining the owner-only `carrier_id` guard.
   - **View fixes & catalog enablers:** restore `coalesce(d.sale_price, d.list_price)` in `v_pos_stock` (preserving all 12 columns including `cost` and `carrier_id`); append `acquisition` to `v_pos_catalog`; add `rpc_pos_tab_counts()` (`SECURITY DEFINER`, `pos_is_member()`) returning exact tab and category counts without the 1,000-row PostgREST cap.
   - **Device write guard:** update `rpc_upsert_device` to reject edits when current `status <> 'in_stock'` and reject target `status` outside `('in_stock', 'written_off')`.
   - **Privilege hardening:** revoke all privileges from `public, anon` and revoke `truncate, references, trigger` from `authenticated` on `categories`, `topup_carriers`, `products`, `sf_orders`, `device_units`, and `topup_wallet_entries`.
   - **Cash book upgrades (preserving ADR 0028–0032):**
     - `ucom_cash_handovers.custodian_id uuid references public.profiles(id)` + updated `ucom_cash_can_evidence`, `ucom_cash_handover_json`, `ucom_cash_depart_days`, and `rpc_cash_execute` (`settle`, `return`, `evidence`).
     - Remove `FOR UPDATE` from read-only `rpc_cash_status()`; expose `custodianId`, `custodianName`, `reporterId`, `canSettle`, and `staffMembers`.
     - Add lightweight read-only `rpc_cash_meta()` (no `FOR UPDATE`) for fast POS polling and receipt pre-checks.
     - Redact `deviceToken` (and nested `receiving_token`) before persisting to `ucom_cash_operations`; add owner-only `rebind_device`; clear `receiving_account` when `correct` switches a sale to `cash`.
   - **`rpc_create_sale` hardening:** enforce `item_discount <= unit_price * qty`, net total `>= 0`, and concurrent `client_uuid` idempotency (`on conflict (client_uuid) do nothing` + re-select).
   - **Server-side aggregation & backup RPCs:** `rpc_report_summary(p_from, p_to)`, `rpc_close_day_summary(p_date)`, `rpc_ledger_totals(p_from, p_to, p_search)`, `rpc_owner_attention()`, and `rpc_export_backup()` (all business + `ucom_cash_*` tables ordered by PK, redacting secrets).
3. **Client/Server Data Layer & Security Hardening**
   - `src/lib/supabase/pagination.ts`: PostgREST-compliant quoted `orIlike()` escaping LIKE wildcards plus `\` and `"`, covered by `pagination.check.mts`.
   - `src/lib/errors.ts`: `UserFacingError`, `CashUserError`, and `toSafeUserError()` so raw JS/fetch/DB English messages are never surfaced to users.
   - `src/lib/auth/getServerSession.ts` + `src/lib/auth/SessionProvider.tsx`: request-cached server session loader (`React.cache`) and client session context (`{ userId, role, displayName }`).
   - `src/proxy.ts`: single `profiles` membership check on protected routes so non-Ucom shared-project accounts (ADR 0008) are blocked cleanly without redirect loops.
   - `src/lib/cash/`: `CashMeta`, `cashMeta()`, `withReceivingMeta()`, `useCashMeta()`, active intake state handoff into `sendReceipt`/`sendRepairReceipt` (removing duplicate RPC roundtrip per sale), `custodianId`/`canSettle`/`staffMembers` types, `rebind_device` support, `deviceToken`-safe proof verification, and `toSafeUserError` usage.
   - `src/lib/line/` & `src/app/api/line/`: clean `buildDigestSections()` helper replacing `.slice(3, -1)` + `JSON.stringify.replaceAll`, `clampAltText()` `<= 400` chars everywhere, `try/catch` + structured JSON server error logging (no tokens/PII), and `vercel.json` cron schedule (`*/15 * * * *`) for `/api/line/cash-reminder`.
   - `tests/e2e/global-teardown.ts`: read `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` from env instead of hardcoded credentials.

### Wave 2 — Shell, Navigation, Session Wiring & Page Migration

- Wire `getServerSession()` + `SessionProvider` in `(staff)/layout.tsx` and `(owner)/layout.tsx` so pages stop firing duplicate client-side `auth.getUser()` + `profiles` queries.
- Migrate `/pos`, `/close-day`, `/report`, `/expenses`, `/settings`, and owner attention indicators to `rpc_pos_tab_counts`, `rpc_cash_meta`, `rpc_close_day_summary`, `rpc_report_summary`, `rpc_ledger_totals`, `rpc_owner_attention`, and `rpc_export_backup`.
- Add custodian picker and `canSettle`-gated controls to `/cash` and `/liff/deposit`, and owner-only receiving-device rebind dialog to `/cash` or `/settings`.

### Wave 3 — Verification, Build & Release Readiness

- Static SQL invariant checks (`supabase/migrations/production-upgrade-p0.check.mts`) + all `*.check.mts` unit suites.
- Full Next.js production build (`npm run build`), TypeScript check (`npx tsc --noEmit`), and lint.
- Separate R0 approval required before any production migration apply, Vercel deploy, cron activation, or LINE send.

## File Ownership (Wave 1 vs Wave 2)

| Owner | Paths |
| --- | --- |
| Wave 1 (`backend-core`) | `docs/adr/0033-*.md`, `docs/pos/plan-production-upgrade-2026-12-22.md`, `supabase/migrations/20261222120000_production_upgrade_p0_and_enablers.sql`, `supabase/migrations/production-upgrade-p0.check.mts`, `src/lib/**`, `src/proxy.ts`, `src/app/api/line/**`, `tests/e2e/global-teardown.ts`, `vercel.json` |
| Wave 2 (frontend) | `src/app/globals.css`, `src/app/layout.tsx`, `src/app/_components/**`, `src/app/(staff)/**`, `src/app/(owner)/**` |

## Cron Schedule Note (`vercel.json`)

- Configured at `*/15 * * * *` targeting `/api/line/cash-reminder` (authenticated by Vercel `CRON_SECRET` bearer header).
- `rpc_cash_reminder_claim` enforces `ucom_cash_reminder_config.enabled = true`, Bangkok local time `>= remind_at`, and at-most-once delivery per `send_date` with a 5-minute retry lease.
- If the Vercel project is on the Hobby plan (which limits cron frequency to once per day), switch the schedule to a single daily UTC time matching the shop's `remind_at` or invoke `/api/line/cash-reminder` from an external scheduler with `Authorization: Bearer $CRON_SECRET`.

## Acceptance Criteria

1. No existing migration file in `supabase/migrations/` is modified; all DB changes live in `20261222120000_production_upgrade_p0_and_enablers.sql`.
2. Every `SECURITY DEFINER` function pins `search_path = ''`, enforces `pos_is_member()` or `pos_is_owner()`, and revokes `public`/`anon` execute grants.
3. All unit and SQL invariant checks pass:
   - `node src/lib/supabase/pagination.check.mts`
   - `node src/lib/errors.check.mts`
   - `node src/lib/cash/money.check.mts`
   - `node src/lib/cash/operations.check.mts`
   - `node src/lib/line/cashFlex.check.mts`
   - `node src/lib/line/digestFlex.check.mts`
   - `node src/lib/line/deposit.check.mts`
   - `node src/app/api/line/webhook/route.check.mts`
   - `node supabase/migrations/production-upgrade-p0.check.mts`
4. Zero `any` types, zero hardcoded credentials, zero plaintext `deviceToken` stored in `ucom_cash_operations`, and zero raw English DB/JS error leakage in `toSafeUserError`.
5. No production database or API is touched during local implementation or verification.
