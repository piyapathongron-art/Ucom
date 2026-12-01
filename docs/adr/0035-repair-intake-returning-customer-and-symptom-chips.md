# ADR 0035: Repair intake finds returning customers by phone from v_pos_repairs, and symptom chips write into the free-text symptom

Status: Accepted 2026-12-01 (owner answers below). UI only, no migration.

## Context

The v2 repair intake board (`RepairIntakeV2`, `RepairIntakeMobileV2` on the design canvas) asks for two things the current form lacks:

- a "returning customer" line that fills the name from earlier jobs found by phone;
- one-tap symptom chips.

Facts checked before deciding:

- `v_pos_repairs` (migration `20260807100000_pos_phase6_repairs.sql`) is readable by every member, staff included. It already exposes `customer_name` and `customer_phone` for every job, and the repair list shows them.
- Ucom is one shop. No table has a tenant or shop column, and the view is gated only by `pos_is_member()`. A lookup cannot leak across tenants.
- `repair_jobs.symptom` is one free-text column. Phones are stored as typed, with no normalisation.
- e2e never fills the phone field, so autofill cannot change any test.

## Decision

1. **Lookup:** the client queries `v_pos_repairs` by phone. There is no new RPC.
2. **Autofill:**
   - It runs once the phone has at least 9 digits, after a 300 ms debounce.
   - It matches the phone as typed, as digits only, and as `0XX-XXX-XXXX`.
   - On a match it shows "ลูกค้าเก่า · เคยซ่อม N ครั้ง ล่าสุด <month year>".
   - It fills the name from the newest job only when the name field is empty. It never overwrites a typed name.
3. **Symptom chips** are a constant list in code: แบตเสื่อม, จอแตก, ชาร์จไม่เข้า, ตกน้ำ, ลำโพง/ไมค์.
4. **Chip behaviour:**
   - Tapping a chip appends its word to the symptom text, separated by ", ". Tapping it again removes the word.
   - A chip shows as pressed when the text contains its word.
   - Staff can still type anything. Storage stays the single `symptom` column.
5. **No "save and add another"** on repair intake: it is one customer at a time.
6. **Field order:** the phone comes before the name. The form has two sections, "1 · ลูกค้า" and "2 · เครื่องและอาการ". On phones the note is behind "+ เพิ่มโน้ต".

## Options not chosen

- **A new RPC that returns only the name, a count and the last date.** It exposes less, but staff already see the same data in the repair list. It would cost a migration and a production apply and protect nothing.
- **No autofill.** It is simpler, but staff would retype regular customers' names.
- **Symptom chips from the most common past symptoms.** Free-text history is too noisy to rank.
- **Chips configured in settings.** Nobody asked for this. The list changes in one line of code.
- **A separate symptoms column or tags table.** It would change the data model for a convenience feature, and reports would read two places.

## Consequences

- A phone stored in a fourth format, such as `+66…`, is not matched. The form then simply shows no returning-customer line.
- If several names exist for one phone, the newest job's name wins.
