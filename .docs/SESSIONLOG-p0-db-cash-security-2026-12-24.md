# Session Log — P0 DB, Cash Book (ADR 0035) & Security Fixes (`2026-12-24`)

- **Branch:** `fix/p0-db-cash-security` (branched cleanly from `origin/main` `a5d555b` after closing superseded Draft PR #27)
- **Scope:** Re-based P0 DB/security fixes onto `main` (ADR 0033 light soft-cards + ADR 0034 SF dealer account) without touching UI or overwriting `20261125*` / `20261201*` migrations.

## สรุปการเปลี่ยนแปลง
- **ADR 0035:** `docs/adr/0035-cash-handover-custodian-and-device-rebind.md` (`custodian_id` + owner-only `rebind_device` + `deviceToken` redaction)
- **Forward SQL Migration:** `supabase/migrations/20261224120000_p0_db_cash_security.sql`
  - `categories_member_read` RLS (คง `rpc_upsert_product` / `rpc_upsert_device` / `rpc_create_sale` จาก `20261125*` ไว้เดิมทั้งหมด)
  - คืน `v_pos_stock` เป็น `coalesce(d.sale_price, d.list_price)`, เพิ่ม `acquisition` ใน `v_pos_catalog` + `rpc_pos_tab_counts()`
  - Revoke `public`/`anon` และ `TRUNCATE`/`REFERENCES`/`TRIGGER` จาก `authenticated` บน 6 ตารางหลัก
  - Cash book: ถอด `FOR UPDATE` จาก `rpc_cash_status()`, เพิ่ม `rpc_cash_meta()`, เพิ่ม `custodian_id`, เพิ่ม owner-only `rebind_device`, redact `deviceToken` จาก `ucom_cash_operations.payload`, ล้าง `sales.receiving_account` เมื่อ `correct` เป็น `cash` (คง ADR 0031 & 0032)
  - Server RPCs: `rpc_report_summary`, `rpc_close_day_summary`, `rpc_ledger_totals`, `rpc_owner_attention`, `rpc_export_backup` (รวม `sf_dealer_entries` + ตัด secrets), `rpc_update_repair_details` (คง ADR 0010/0026)
- **Tests & Types:**
  - `supabase/migrations/p0-db-cash-security.check.mts` + `supabase/tests/database/06_p0_db_cash_security.test.sql` (18 pgTAP assertions)
  - `src/lib/supabase/pagination.ts` (PostgREST-quoted `orIlike()`) + `pagination.check.mts`
  - `src/lib/types/database.ts` (เพิ่ม types สำหรับ `v_pos_catalog.acquisition` และ RPC ใหม่)
  - `tests/e2e/env.ts` + กวาด hardcoded `123456` ออกจาก 9 ไฟล์ใน `tests/e2e/`

## ผลทดสอบ
- `npx tsc --noEmit` & `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run build` (Next.js 16.3.0 Turbopack): PASS (19/19 routes)
- `20/20` `*.check.mts`: PASS
- Local Supabase Postgres 17 (`public.ecr.aws/supabase/postgres:17.12.0.009`): apply ครบ **39 migrations** + ผ่าน pgTAP ครบ **6/6 files (69 assertions)** (`01`–`06`)
- `grep "123456" tests/`: 0 matches
- Production apply (`20261224120000`): ⏭️ ยังไม่ apply (รอ confirm R0)
