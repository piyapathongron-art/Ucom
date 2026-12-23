# Session Log — Production Upgrade Waves 0–3 (`2026-12-22`)

- **Branch:** `feat/production-upgrade` (branched from `origin/main` `5d70377` after stashing prior dirty `main` tree to `git stash@{0}` `pre-sync-local-main-2026-12-22`)
- **Scope:** Fullstack P0 hotfixes, ADR 0033 (`custodian_id` + `rebind_device`), WCAG 2.1 production Design System + 9 UI primitives, Daily-Life UX upgrades across all Staff & Owner pages, and server-side aggregation/backup/attention RPCs.

## สรุปการเปลี่ยนแปลงหลัก
1. **Docs & SQL Migration (Forward-only, zero edits to applied migrations):**
   - `docs/adr/0033-cash-handover-custodian-and-device-rebind.md`
   - `docs/pos/plan-production-upgrade-2026-12-22.md`
   - `supabase/migrations/20261222120000_production_upgrade_p0_and_enablers.sql` + `production-upgrade-p0.check.mts`
   - `vercel.json` (`*/15 * * * *` cron for `/api/line/cash-reminder`)
2. **Backend, Auth, Cash & LINE Hardening (`src/lib/**`, `src/proxy.ts`, `src/app/api/line/**`, `tests/e2e/global-teardown.ts`):**
   - `SessionProvider` + `getServerSession()` (React `cache()`), `proxy.ts` shared-project membership guard
   - PostgREST-quoted `orIlike()` + `pagination.check.mts`, `toSafeUserError()` + `errors.check.mts`
   - Cash client: `rpc_cash_meta()`, single-fetch `withReceivingMeta` → `sendReceipt`, `custodianId`, `buildRebindDevicePayload`, `deviceToken` redaction
   - LINE: `buildDigestSections()`, `altText <= 400`, structured JSON error logging; removed hardcoded E2E password from `global-teardown.ts`
3. **Production Design System (`src/app/globals.css`, `src/app/layout.tsx`, `src/app/_components/**`):**
   - WCAG AA+ tokens (`--color-ink-faint`, `--color-border-control`, `--color-danger-bg`, `--color-info`/`bg`, contrast-safe `:disabled`, `textarea` radius fix, `JetBrains_Mono`, `.num`)
   - 9 typed primitives in `src/app/_components/ui/` (`Button`, `FormField`/`Input`/`Select`/`Textarea`, `SegmentedTabs`, `Badge`, `StatCard`, `InlineAlert`, `PaymentMethodPicker`, `formatBaht`/`itemKindLabel`)
   - Hardened `Modal`, `Drawer`, `ConfirmDialog`, `AppToaster`, `ErrorPanel`, `Skeleton`, `NavBar` (Thai `Intl.Segmenter` initials, distinct `/cash` icon, mobile `/pos` dimmed per ADR 0015), `LedgerAddDialog` (daily expense presets)
4. **Staff & Owner Pages (`src/app/(staff)/**`, `src/app/liff/**`, `src/app/(owner)/**`):**
   - Global `<PendingCashRequests />` in staff & owner layouts + `<SessionProvider>`
   - `/pos`: Cart full reset + `ไทยช่วยไทย` fix, SF+ guard on scan/bestsellers using `v_pos_catalog.acquisition`, compact 44px `PosStatusBar`, collapsed discount/note, toast + change calculator, keyboard shortcuts, Hold Bill, POS topup wallet balance & presets
   - `/stock`: unified cost save in `StockDrawer`, low-stock filter, barcode scan → Drawer, mobile cards, `/consignments` links
   - `/topup`: clickable wallet cards, quick amount chips, `PaymentMethodPicker`, `PaginationControls`, decoupled history pagination, mobile cards
   - `/repairs`: 5-state semantic badges, primary CTA when `ready`, ฿0 confirm, `tel:` links, page-level modals + `useCashMeta()`, non-cost edit modal (ADR 0010/0026 preserved)
   - `/consignments` & `/sf-commissions`: fixed error swallowing, searchable in-stock device picker, net preview, tab counts, mobile cards, SF+ `฿0` shortcut + toast + `beforeunload`
   - `/cash` & `/liff/deposit`: `custodianId` selector & `canSettle` guard, owner `rebind_device` modal, `CashForm` `localStorage`, Bangkok `depositedAt` default, `เพิ่ม/ลด` toggle, `?correct=` deep-link (ADR 0028–0031 preserved)
   - `/close-day`: split table pagination, `rpc_close_day_summary`, Thai `item.kind`, expandable bill items without cost/profit (ADR 0014), blind 3-step count preserved (ADR 0032)
   - `/report`, `/expenses`, `/settings`: Owner Action Strip (`rpc_owner_attention`), `rpc_report_summary`, keyboard-accessible rows, `rpc_ledger_totals` + `date` filter fix, mobile cards, `rpc_export_backup()` complete backup + last-backup timestamp

## ผลทดสอบ
- `npx tsc --noEmit`: PASS (0 errors)
- `npm run lint`: PASS (0 errors, 0 warnings)
- 17/17 `*.check.mts`: PASS (รวม `production-upgrade-p0.check.mts` — 16 `SECURITY DEFINER` functions รวม `rpc_update_repair_details`)
- `npm run build` (Next.js 16.3.0 Turbopack หลังล้าง `.next`): PASS (Compiled 3.0s, TypeScript 3.3s, 19/19 pages)
- Real PostgreSQL 17 runtime check (ephemeral Docker `postgres:17`, apply ครบทั้ง 35 migrations จนถึง `20261222120000`): PASS — ยืนยัน `categories` RLS + `rpc_upsert_product`, `v_pos_stock.sale_price`, `v_pos_catalog.acquisition`, `rpc_pos_tab_counts`, `rpc_upsert_device` guard, 6-table `TRUNCATE` revokes, `rpc_update_repair_details`, `deviceToken` redaction, `rpc_cash_meta`, `correct` null `receiving_account`, ADR 0033 (`custodian_id` + `rebind_device`), `rpc_report_summary`, `rpc_close_day_summary`, `rpc_ledger_totals`, `rpc_owner_attention`, และ `rpc_export_backup`
- Security & Vercel deploy hygiene: กวาด hardcoded `123456` ออกจากทุกไฟล์ใน `tests/e2e/` (รวมศูนย์ผ่าน `tests/e2e/env.ts`, `grep "123456" tests/` = 0 matches), และปรับ `vercel.json` เป็น `{"crons": []}` กัน deploy พังบน Vercel Hobby / 401 ก่อนตั้ง `CRON_SECRET`
- E2E selectors: อัปเดต 4 ไฟล์ (`stock-owner.spec.ts`, `redesign-write.spec.ts`, `repairs.spec.ts`, `topup-live-acceptance.spec.ts`) ให้ตรง UX ใหม่แล้ว
- Browser smoke check (`http://localhost:3015`, read-only ไม่ได้ล็อกอิน prod): PASS — `/pos` redirect `/login?next=%2Fpos`, `/login` desktop (`1366×768`) & mobile (`390×844`) แสดง WCAG tokens (`#15141b`, `#524f66`, `#ddff8d`, `#88849a`) ครบ 0 console/network errors 0 horizontal overflow, `/liff/deposit` แสดง LIFF fallback ตาม ADR 0029 ไร้ error
- ยังไม่เทส (รอ confirm): Apply migration `20261222120000` ลง prod DB (R0), Authenticated browser walkthrough ทุกหน้าหลังล็อกอินด้วยบัญชีจริง, และรัน Playwright suite

