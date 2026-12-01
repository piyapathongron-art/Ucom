# Session log: v2 repair intake (2026-12-01)

This continues branch `design/v2-add-flows` (log `SESSIONLOG-v2-add-flows-consign-device-2026-11-26.md`). Earlier commits on the branch:

- `a5e2350`: add-device and consign-out
- `f6ccd6e`: add-product
- `4e08e58`: SF intake

Nothing is pushed.

## Decided

- [ADR 0035](../docs/adr/0035-repair-intake-returning-customer-and-symptom-chips.md) records the owner's answers to the grilling round. All of them followed the recommendations:
  - the returning-customer lookup reads `v_pos_repairs` from the client, with no RPC;
  - a fixed list of five symptom chips writes into the free-text `symptom`;
  - there is no "save and add another" on repair intake.

## Done

- `repairs/intake.ts`, with the asserts in `intake.check.mts`, which pass:
  - `phoneVariants`: the phone as typed, digits only, and `0XX-XXX-XXXX`;
  - `toggleSymptom` and `hasSymptom`;
  - `SYMPTOM_CHIPS`.
- `repairs/IntakeForm.tsx`:
  - two sections: "1 · ลูกค้า" with the phone before the name, and "2 · เครื่องและอาการ";
  - the returning-customer line "ลูกค้าเก่า · เคยซ่อม N ครั้ง ล่าสุด <เดือน ปี>". The name is filled from the newest job only when the field is empty;
  - symptom chips above a 2-row textarea;
  - on phones the note is behind "+ เพิ่มโน้ต";
  - "* ต้องกรอก" in the footer.
  - The banner says "— ชื่อตรงกับงานล่าสุด" rather than "เติมชื่อให้แล้ว", because it cannot tell an autofilled name from a typed one.
- All e2e test IDs are kept: `intake-customer-name`, `intake-customer-phone`, `intake-device-desc`, `intake-symptom`, `intake-quoted-price`, `intake-note` and `intake-submit`.

## Checks

- `tsc` and `eslint` on `repairs/` pass, and so does `node intake.check.mts`.
- Browser check on the user's dev server as staff (read-only; no submit, no POST and no `/rpc/` call): 7 steps passed.
  - Passed: the layout and field order, no banner for unknown or short phones, symptom chip add, remove and free typing, submit enabled only with name and device, price and note side by side, the mobile note behind "+ เพิ่มโน้ต", no console errors.
  - **Blocked:** the returning-customer autofill. Production has no repair jobs yet (0 under "ทั้งหมด"), so no phone could match. So these are unverified in a browser: the banner, the name autofill, phone-format matching, and not overwriting a typed name. The phone-variant helper is covered only by `intake.check.mts`.

## SF wording (owner decided)

- The SF intake footer now says **"ยอดค้างจ่ายร้านตัวแทน"**. This matches ADR 0034 and the existing บัญชีร้านตัวแทน screen. It replaces the board's "ยอดที่ต้องจ่าย SF".

## e2e run against production, through the local dev server

The owner asked to run e2e and real saves, added `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`, and approved downloading the Playwright Chromium.

- **Run 1, port 3000:** 10 specs through a temporary config, since removed.
  - 18 passed, including:
    - stock-staff: add product, add device, receive an SF order;
    - stock-owner;
    - repairs: intake, the status walk, and the owner view;
    - redesign-readonly R3, R4, R6. R6 covers the consign-out validation and the SF scan and duplicate check.
  - 17 did not really run, because 11 spec files pin `baseURL` to `localhost:3002`.
- **Run 2, port 3002, default config:** barcode, consignments, pos, sf, and redesign-write W3, W4 and W4b. 5 passed and 8 failed.
  - **Passed:** W3 (stock drawer: a failed save keeps the draft, then create and edit persist), W4b, sf financing, POS search, POS top-up.
  - **barcode** failed in run 2: the drawer was still on "กำลังบันทึก…" at 5 s. It passed when re-run alone with a trace, POS scan included. It was probably first-compile slowness on a freshly started server, so it is treated as flaky.
  - **consignments** (out/in, keep custody): it got through add-device (the new form), consign-out (the new dialog) and "แจ้งขาย". It failed at "รับเงิน", like the POS cash checkouts and the sf cash sale. All of those hit "รับเงินได้เฉพาะเครื่อง…", the cash-book receiving-device rule, because the test browser is not the receiving device. This is environment, not this branch.
- **Pre-existing failures, unrelated to this branch:**
  - R1: the sidebar has a new "เงินสด / นำฝาก".
  - R2: the test expects the font Inter; it is Anuphan since ADR 0033.
  - R5: the drawer is 400 wide, the test expects 380 (a known bug).
  - R8: `rpc_cash_status` POSTs in a read-only test.
  - R9: close-day timed out.
  - features-readonly: no wallet cards.
  - W4: the test expects the highlight class `bg-brand-ink` and gets `bg-accent/60` (a stale test). It fails before it reaches the new dialog's duplicate checks.
  - repairs part-cost, abandon and close.
  - The consignments return test: its delete is blocked by the cash guard.
- **Root cause found: abandoning a repair is broken in production.**
  - `ucom_cash_guard_source` (migration `20261007104638`) refuses any `closed_at` change on `repair_jobs` that is not a billed close.
  - The fix, "abandon without a bill needs no cash operation", is in `20261125120000_rpc_audit_fixes.sql`, which is not applied yet.
  - Until it is applied, the "ตัดงานทิ้ง" button fails for every job, and the e2e abandon test fails.
- **Test data left in production.** The teardown cannot delete it: the cash guard refuses every DELETE once the cash book has an epoch, and the FK chain consignments → device_units → sf_orders blocks the rest. As of the end of the run:
  - 6 `repair_jobs` named `ZZTEST%`
  - 7 `device_units` named `ZZ%`
  - 3 `consignments`
  - 4 `sf_orders`
  - Staff see these in /repairs, /stock (devices), the consignment lists and SF บิลค้าง.
  - Abandoning the 6 jobs through `rpc_set_repair_status` was tried with the owner's approval. It was refused for the reason above, and nothing changed.
- The e2e teardown (`tests/e2e/global-teardown.ts`) is now incompatible with the cash guard, which is older than this branch. Every run that writes leaves data behind.
