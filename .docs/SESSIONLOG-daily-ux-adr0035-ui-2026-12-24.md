# Session Log — Daily UX & ADR 0035 UI on ADR 0033 (`2026-12-24`)

- **Branch:** `feat/daily-ux-and-adr0035-ui` (stacked cleanly on `fix/p0-db-cash-security` / PR #28 over `origin/main` `a5d555b`)
- **Scope:** Wire ADR 0035 UI (`custodianId`, `rebind_device`, `rpc_cash_meta`), fix remaining frontend P0 bugs, and add daily-life counter & owner power tools strictly on ADR 0033 Light Soft-Cards + `shadcn/ui`.

## สรุปการเปลี่ยนแปลง
1. **Shared Cash, Errors, LINE & Layouts (`src/lib/**`, `src/app/api/line/**`, `(staff)/layout.tsx`, `(owner)/layout.tsx`, `/cash`, `/liff/deposit`):**
   - `toSafeUserError()` + `UserFacingError` / `CashUserError` ใน `src/lib/errors.ts`
   - `cashMeta()`, `useCashMeta()`, `withReceivingMeta()`, single-fetch `sendReceipt` / `sendRepairReceipt`, `buildRebindDevicePayload`, `deviceToken` redaction ใน `operations.ts`
   - ย้าย `PendingCashRequests` ขึ้น `<GlobalPendingCash />` บน `(staff)/layout.tsx` และ `(owner)/layout.tsx` พร้อม `PENDING_CASH_EVENTS` bridge ให้ `/pos`
   - LINE: `altText <= 400`, `rebind_device` title, structured JSON error logs, webhook `try/catch`
   - `/cash` & `/liff/deposit`: optional `"ผู้ถือเงินไปฝาก"` (`custodianId`) ใน `day-selection.tsx`, `canSettle !== false` read-only guard ใน `handover-card.tsx`, owner `"ย้ายเครื่องรับเงินหลัก (Rebind)"` dialog ใน `owner-controls.tsx`, `?correct=table:id` deep-link, Bangkok default `depositedAt`
2. **Counter, Stock, Topup & Repairs (`/pos`, `/stock`, `/topup`, `/repairs`):**
   - `/pos`: แก้ P0 ปุ่มเงินสด/โอนล้าง `receivingAccount` (`ไทยช่วยไทย` ไม่ปนเงินสด), รีเซ็ต Cart หลังปิดบิล, กันยอดสุทธิติดลบ, ใช้ `v_pos_catalog.acquisition` + `rpc_pos_tab_counts` + `useCashMeta`, toast ปิดบิล, คิดเงินทอน, keyboard shortcuts (`/`/`F2`/`F8`/`Ctrl+Enter`/`Esc`), Hold Bill (สูงสุด 3 บิล), ล้างตะกร้า + `beforeunload`, ยอดวอลเล็ต + ปุ่มยอดด่วนในแท็บเติมเงิน
   - `/stock`: บันทึกต้นทุนในปุ่มหลัก (คง `qtyToSend` จาก PR #25 และปุ่ม `stock-save-cost-*`), ตัวกรองใกล้หมด (`≤ 3`) + `?filter=low`, `useBarcodeScanner` เปิด Drawer
   - `/topup`: การ์ดวอลเล็ต 3 ค่ายกดเลือกได้, ปุ่มยอดด่วน, รีเซ็ตวิธีชำระหลังส่ง, แยก pagination `useEffect`
   - `/repairs`: ยก `useCashMeta()` ขึ้นระดับหน้า (เลิกยิงต่อแถว), `tel:` กดโทร, เตือนยืนยันปิดงาน `฿0`, Modal `"แก้ไขข้อมูลงาน"` ผ่าน `rpc_update_repair_details` (คง ADR 0010/0026 ซ่อน `part_cost`), `?status=ready`
3. **Owner Cockpit, Close-Day & Consignments (`/report`, `/expenses`, `/settings`, `/close-day`, `/consignments`, `/sf-commissions`):**
   - `/report`: `OwnerActionStrip` (`rpc_owner_attention`), `rpc_report_summary` (fallback `PGRST202`), SF+ pending clickable link, keyboard-accessible rows
   - `/expenses`: `rpc_ledger_totals` แยกจาก pagination, แก้ `shop_income.received_at` เป็น `YYYY-MM-DD`, ลิงก์ `/cash?correct=...`
   - `/settings`: `rpc_export_backup()` ครบทุกตาราง (รวม `sf_dealer_entries`) + แสดงเวลาสำรองล่าสุด
   - `/close-day`: แยก table pagination `useEffect`, `rpc_close_day_summary`, แปล `item.kind` เป็นไทย, กางดูรายการในบิล (ไม่โชว์ต้นทุน/กำไรตาม ADR 0014), คง blind count 3 ขั้น (ADR 0032)
   - `/consignments` & `/sf-commissions`: แก้ error swallowing ด้วย `toSafeUserError`, searchable picker เครื่องฝากออก + preview ยอดสุทธิ, ปุ่มลัด `฿0 (ไม่มีค่าคอม)` + toast (คง ADR 0034 `SfDealerAccount`)

## ผลทดสอบ
- `npx tsc --noEmit` & `npm run lint`: PASS (0 errors, 0 warnings)
- `20/20` `*.check.mts`: PASS
- `npm run build`: PASS (Next.js 16.3.0 Turbopack, 19/19 routes)
- GitHub CI & Vercel Preview บน PR #28 และ PR #29: PASS 4/4 ทั้งคู่
- Authenticated Browser Walkthrough (read-only ที่ `http://localhost:3015`, `1366×768`): PASS ครบ **10/10 หน้า** (`/report`, `/pos`, `/stock`, `/topup`, `/repairs`, `/consignments`, `/cash`, `/close-day`, `/expenses`, `/settings`) — `200 OK`, 0 console errors, 0 failed requests, 0 horizontal overflow, ADR 0033 Light Soft-Cards สะอาดทุกหน้า
- Production Apply Runbook (`docs/pos/apply-2026-12-24/`): dry-run ผ่านบน local Supabase Postgres 17 — `01-preflight.sql` **6/6 `ok = t`**, `02-apply-p0-db-cash-security.sql` ผ่านใน 1 transaction, `03-readback.sql` **30/30 `ok = t`**
- ยังไม่ทำ (R0): Apply migration `20261224120000` ลง prod DB และกด Ready & Merge PR #28 → PR #29
