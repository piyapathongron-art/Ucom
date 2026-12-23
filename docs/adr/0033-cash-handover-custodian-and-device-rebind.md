# ADR 0033: Handover custodian authorization and owner-controlled receiving-device rebind

Status: Accepted product and engineering decisions on 2026-12-22; implemented locally, migration not yet applied to production.

Builds on [ADR 0027](0027-track-bank-deposits-and-carry-pending-cash.md) (handover custody lifecycle and single designated receiving POS), [ADR 0028](0028-line-deposit-day-allocations.md) (conserved daily allocations and immutable operation snapshots), and [ADR 0031](0031-departure-without-receiving-pause.md) (deposit departure without receiving-POS pause).

## Context

Two operational gaps surfaced when preparing the two-fund cash book for sustained daily shop operation:

1. **Delegated deposit custody.** Under ADR 0027/0028, `ucom_cash_handovers` stored `reporter` (a profile UUID) and `custodian` (free text only). Only `reporter` or an owner could `settle`, `return`, upload evidence, or replace disputed evidence. In practice, one staff member at the counter often records the departure while another staff member carries the cash to the bank and needs to upload the bank slip and settle the handover from their own account.
2. **Receiving-POS browser loss or hardware replacement.** ADR 0027 binds cash intake to one `receiving_device` UUID and a SHA-256 `device_key_hash` derived from a random secret stored in browser `localStorage`. If the main POS browser clears site data, switches browsers, or is replaced after a hardware failure, the shop cannot issue receipts or resume receiving until `ucom_cash_book.receiving_device` and `device_key_hash` are updated. There was no in-app recovery path.

## Decisions

### 1. Optional `custodian_id` on `ucom_cash_handovers`

- Add `custodian_id uuid references public.profiles(id)` (nullable) to `public.ucom_cash_handovers`, preserving the existing `custodian` display text for snapshots and legacy rows.
- When recording `handover_days` (or legacy `handover`), the client may pass an optional `custodianId`. The server validates that `custodianId` exists in `public.profiles` and resolves the custodian display name from `profiles` when omitted.
- Extend `settle`, `return`, `evidence`, and `ucom_cash_can_evidence` to authorize `h.reporter = auth.uid() or h.custodian_id = auth.uid() or public.pos_is_owner()`.
- Expose `custodianId`, `custodianName`, `reporterId`, and `canSettle` on each handover returned by `rpc_cash_status()` and `rpc_cash_handover()`, and include `staffMembers` (`id`, `displayName`, `role` for active shop profiles) in `rpc_cash_status()` to populate the custodian picker.
- Storage upload paths remain prefixed by the uploading actor's `auth.uid()` (`<uid>/<handoverId>/<uuid>.<ext>`), so an audit trail always distinguishes whether the reporter, custodian, or owner uploaded the slip.

#### Alternatives not selected

- **Allow any `pos_is_member()` to settle, cancel, or upload evidence for any handover:** simpler SQL, but destroys custody accountability and permits an uninvolved staff account to close out or replace evidence on another person's in-flight bank deposit. Rejected.
- **Require `custodian_id` to be non-null for all handovers:** breaks compatibility with existing rows and blocks cases where cash is handed to an owner-approved courier without a POS account. Rejected.

### 2. Owner-only `rebind_device` action in `rpc_cash_execute`

- Add `action = 'rebind_device'` to `public.rpc_cash_execute`, gated strictly by `public.pos_is_owner()`.
- Require:
  - an already-opened cash book matching `p_epoch`;
  - a non-empty trimmed `reason`;
  - explicit owner attestation `confirmNoPendingBills: true` confirming that no un-synced bills remain on the replaced browser;
  - a valid `deviceId` UUID and 64-hex-character `deviceToken` generated on the new receiving POS browser.
- Under the singleton `ucom_cash_book` lock, update `receiving_device` and `device_key_hash = sha256(convert_to(deviceToken, 'UTF8'))`, clear any stale `receiving_paused` / `ack_version` / `ack_at` state from the lost device so the new POS is not permanently wedged, and increment `version`.
- Redact `deviceToken` before persisting `payload` in `public.ucom_cash_operations` (applied across all actions, including `open`, `sale`, `repair_close`, `consign_sell`, `consign_settle`, `income`, and `rebind_device`) so the plaintext receiving-device secret is never stored in the database.
- Emit an immutable operation snapshot so the server action posts a best-effort LINE group notice identifying the owner, timestamp, and reason for the device change.

#### Alternatives not selected

- **Manual SQL-only operational runbook:** avoids adding an RPC action, but forces developer intervention during live shop hours, risks direct SQL mistakes against a shared production database, bypasses `ucom_cash_operations` audit history, and sends no LINE notification. Rejected.
- **Allow staff to rebind the receiving POS:** weakens the single-receiving-POS concurrency boundary in ADR 0027 by letting any phone hijack intake mid-shift. Rejected.

## Consequences

- Handover custody remains tightly scoped to the reporter, the named custodian profile, and the owner; no unrelated member gains write or evidence-read rights.
- Existing `ucom_cash_operations` replay checks and client-side `validatesCashProof` strip `deviceToken` when comparing payloads so redaction preserves idempotent replay and proof verification.
- Rebinding clears any prior receiving pause on the lost browser; the owner's `confirmNoPendingBills: true` attestation is the explicit operational gate before intake resumes on the replacement browser.
- Applying `supabase/migrations/20261222120000_production_upgrade_p0_and_enablers.sql` to production remains a separate, explicitly approved deployment step.
