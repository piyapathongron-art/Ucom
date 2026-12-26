# Apply Runbook — `20261224120000_p0_db_cash_security.sql` (ADR 0035 + P0 DB Fixes)

ใช้สำหรับ apply migration จาก **PR #28** ลงโปรเจกต์ Supabase Production (`bihgcdceovfettoxmgme`) ด้วยมือตาม ADR 0008 (**ห้ามใช้ `supabase db push`** เพราะเป็นโปรเจกต์แชร์กับ DailyGold)

## 1. สิ่งที่ migration นี้ทำ
- เพิ่ม RLS `categories_member_read` ให้ staff อ่านหมวดสินค้าได้ (ไม่ทับ `rpc_upsert_product` / `rpc_upsert_device` / `rpc_create_sale` จาก `20261125*`)
- คืน `v_pos_stock` เป็น `coalesce(d.sale_price, d.list_price)` และเพิ่ม `acquisition` ใน `v_pos_catalog` + `rpc_pos_tab_counts()`
- Revoke `public`/`anon` และ `TRUNCATE`/`REFERENCES`/`TRIGGER` จาก `authenticated` บน 6 ตารางหลัก (`categories`, `topup_carriers`, `products`, `sf_orders`, `device_units`, `topup_wallet_entries`)
- **ADR 0035 + Cash Book:** ถอด `FOR UPDATE` จาก `rpc_cash_status()`, เพิ่ม `rpc_cash_meta()`, เพิ่ม `ucom_cash_handovers.custodian_id`, เพิ่ม owner-only `rebind_device`, redact `deviceToken` จาก `ucom_cash_operations.payload`, ล้าง `sales.receiving_account` เมื่อ `correct` เป็น `cash` (คง ADR 0031 & ADR 0032)
- เพิ่ม server RPCs: `rpc_report_summary`, `rpc_close_day_summary`, `rpc_ledger_totals`, `rpc_owner_attention`, `rpc_export_backup` (รวม `sf_dealer_entries`), `rpc_update_repair_details` (คง ADR 0010/0026)

## 2. ลำดับดำเนินการ (R0 — ต้องทำทีละขั้น)
1. **Backup ก่อนเสมอ:** รัน backup ฐานข้อมูล (หรือกดสำรองข้อมูลจาก `/settings` + `pg_dump` แบบ `docs/pos/apply-2026-12-22/00-backup.ps1`)
2. **รัน Preflight + Apply + Readback:**
   ```bash
   bash docs/pos/apply-2026-12-24/apply.sh <db-host> postgres.bihgcdceovfettoxmgme
   ```
   - สคริปต์จะรัน `01-preflight.sql` (read-only) ให้ตรวจก่อนว่าทุกแถวได้ `ok = t`
   - พิมพ์ `APPLY` เพื่อยืนยันรัน `02-apply-p0-db-cash-security.sql` ใน transaction เดียว (พังกลางทางจะ rollback ทั้งหมด)
   - จากนั้นรัน `03-readback.sql` อัตโนมัติ — **ทุกแถวต้องได้ `ok = t`**
3. **Merge PRs ตามลำดับ:**
   1. กด Ready & Merge **PR #28** (`fix/p0-db-cash-security` → `main`)
   2. เปลี่ยน base ของ **PR #29** (`feat/daily-ux-and-adr0035-ui`) เป็น `main` แล้วกด Ready & Merge
4. **ตรวจหลัง Deploy บน Production:**
   - `/report` → เห็นแถบ `ต้องจัดการวันนี้` (`OwnerActionStrip`)
   - `/pos` → บัญชี Staff เห็นแท็บหมวดสินค้า, ทดลองสลับ `ไทยช่วยไทย` → `เงินสด`
   - `/cash` → เห็น dropdown `ผู้ถือเงินไปฝาก` และปุ่ม `ย้ายเครื่องรับเงินหลัก (Rebind)` ฝั่งเจ้าของ
   - `/settings` → กดสำรองข้อมูลได้ไฟล์ JSON ครบทุกตาราง (version 2)
