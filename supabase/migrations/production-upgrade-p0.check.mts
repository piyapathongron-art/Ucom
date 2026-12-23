import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const sqlPath = fileURLToPath(
  new URL("./20261222120000_production_upgrade_p0_and_enablers.sql", import.meta.url),
);
const sql = readFileSync(sqlPath, "utf8");

function extractBlock(startPattern: RegExp, endMarker = "grant execute"): string {
  const startMatch = sql.match(startPattern);
  assert.ok(startMatch && startMatch.index !== undefined, `Missing block matching ${startPattern}`);
  const rest = sql.slice(startMatch.index);
  const endIdx = rest.indexOf(endMarker);
  return endIdx >= 0 ? rest.slice(0, endIdx + endMarker.length + 80) : rest;
}

// 1. Categories member read RLS & rpc_upsert_product category_id preservation
assert.match(
  sql,
  /create policy categories_member_read on public\.categories\s+for select to authenticated\s+using \(public\.pos_is_member\(\)\)/i,
  "categories_member_read policy must exist",
);
const upsertProductSql = extractBlock(/create or replace function public\.rpc_upsert_product/i);
assert.match(upsertProductSql, /case when payload \? 'category_id' then v_category_id else category_id end/i);
assert.match(upsertProductSql, /not public\.pos_is_owner\(\)/i, "rpc_upsert_product must preserve carrier_id owner guard");

// 2. v_pos_stock restores coalesce(d.sale_price, d.list_price) and keeps cost + carrier_id
const stockViewSql = extractBlock(/create or replace view public\.v_pos_stock/i, "grant select on public.v_pos_stock");
assert.match(stockViewSql, /coalesce\(d\.sale_price,\s*d\.list_price\)/i);
assert.match(stockViewSql, /p\.cost/i);
assert.match(stockViewSql, /p\.carrier_id/i);

// 3. v_pos_catalog adds acquisition column & rpc_pos_tab_counts exists
const catalogViewSql = extractBlock(/create or replace view public\.v_pos_catalog/i, "grant select on public.v_pos_catalog");
assert.match(catalogViewSql, /null::text\s+as acquisition/i);
assert.match(catalogViewSql, /d\.acquisition::text/i);
assert.match(catalogViewSql, /d\.acquisition <> 'consigned_in'/i);
const tabCountsSql = extractBlock(/create or replace function public\.rpc_pos_tab_counts\(\)/i);
assert.match(tabCountsSql, /security definer/i);
assert.match(tabCountsSql, /set search_path = ''/i);
assert.match(tabCountsSql, /public\.pos_is_member\(\)/i);

// 4. rpc_upsert_device guards status transitions
const upsertDeviceSql = extractBlock(/create or replace function public\.rpc_upsert_device/i);
assert.match(upsertDeviceSql, /not in \('in_stock',\s*'written_off'\)/i);
assert.match(upsertDeviceSql, /v_current_status <> 'in_stock'/i);

// 5. 6-table privilege hardening (named tables only, never blanket schema revoke)
assert.doesNotMatch(sql, /all tables in schema public/i, "Shared schema (ADR 0008): never use blanket revokes");
const hardenedTables = [
  "categories",
  "topup_carriers",
  "products",
  "sf_orders",
  "device_units",
  "topup_wallet_entries",
];
const anonRevokeMatch = sql.match(/revoke all on table[\s\S]*?from public, anon;/i);
assert.ok(anonRevokeMatch, "Must revoke all from public, anon on the 6 tables");
const authRevokeMatch = sql.match(/revoke truncate, references, trigger on table[\s\S]*?from authenticated;/i);
assert.ok(authRevokeMatch, "Must revoke truncate, references, trigger from authenticated on the 6 tables");
for (const table of hardenedTables) {
  assert.match(anonRevokeMatch[0], new RegExp(`public\\.${table}\\b`), `anon revoke missing ${table}`);
  assert.match(authRevokeMatch[0], new RegExp(`public\\.${table}\\b`), `authenticated truncate revoke missing ${table}`);
}

// 6. Cash book upgrades: custodian_id, no FOR UPDATE on rpc_cash_status, rpc_cash_meta, deviceToken redaction, rebind_device
assert.match(
  sql,
  /alter table public\.ucom_cash_handovers\s+add column if not exists custodian_id uuid references public\.profiles\(id\)/i,
);
const canEvidenceSql = extractBlock(/create or replace function public\.ucom_cash_can_evidence/i);
assert.match(canEvidenceSql, /h\.custodian_id = auth\.uid\(\)/i);

const cashStatusSql = extractBlock(/create or replace function public\.rpc_cash_status\(\)/i);
assert.doesNotMatch(cashStatusSql, /\bfor update\b/i, "rpc_cash_status must NOT hold a FOR UPDATE lock");
assert.match(cashStatusSql, /'staffMembers'/);

const handoverJsonSql = extractBlock(/create or replace function public\.ucom_cash_handover_json/i, "revoke all");
for (const field of ["'custodianId'", "'custodianName'", "'reporterId'", "'canSettle'"]) {
  assert.ok(handoverJsonSql.includes(field), `ucom_cash_handover_json missing ${field}`);
}

const cashMetaSql = extractBlock(/create or replace function public\.rpc_cash_meta\(\)/i);
assert.doesNotMatch(cashMetaSql, /\bfor update\b/i, "rpc_cash_meta must NOT hold a FOR UPDATE lock");
for (const field of [
  "'enabled'",
  "'epoch'",
  "'version'",
  "'isReceivingPaused'",
  "'ackVersion'",
  "'receivingDevice'",
  "'pendingBalance'",
  "'drawerBalance'",
]) {
  assert.ok(cashMetaSql.includes(field), `rpc_cash_meta missing ${field}`);
}

const cashExecuteSql = extractBlock(/create or replace function public\.rpc_cash_execute\(/i);
assert.match(cashExecuteSql, /p_payload - 'deviceToken'/, "rpc_cash_execute must redact deviceToken");
assert.match(cashExecuteSql, /values \(p_operation_id, p_epoch, auth\.uid\(\), p_action, v_stored_payload\)/i);
assert.match(cashExecuteSql, /'rebind_device'/, "rpc_cash_execute must support owner-only rebind_device");
assert.match(cashExecuteSql, /confirmNoPendingBills/i, "rebind_device must require confirmNoPendingBills");
assert.match(cashExecuteSql, /if p_action = 'close' then/i, "ADR 0031: pause gate must apply only to close, not handover_days");
assert.doesNotMatch(cashExecuteSql, /if p_action in \('handover_days',\s*'close'\)/i, "ADR 0031 regression: handover_days must not require pause");
assert.match(
  cashExecuteSql,
  /receiving_account = case when v_method = 'cash' then null else receiving_account end/i,
  "sales correct to cash must clear receiving_account",
);

// 7. rpc_create_sale hardening
const createSaleSql = extractBlock(/create or replace function public\.rpc_create_sale/i);
assert.match(createSaleSql, /on conflict \(client_uuid\) do nothing/i);
assert.match(createSaleSql, /v_item_discount > v_unit_price \* v_qty/i);
assert.match(createSaleSql, /v_subtotal - v_bill_discount < 0/i);

// 8. Server-side aggregation & backup RPCs
const reportSql = extractBlock(/create or replace function public\.rpc_report_summary/i);
assert.match(reportSql, /public\.pos_is_owner\(\)/i);
assert.match(reportSql, /'thai_choy_thai'/);

const closeDaySql = extractBlock(/create or replace function public\.rpc_close_day_summary/i);
assert.match(closeDaySql, /public\.pos_is_member\(\)/i);
assert.match(closeDaySql, /'cashBills'/);
assert.match(closeDaySql, /'cashParts'/);

const ledgerSql = extractBlock(/create or replace function public\.rpc_ledger_totals/i);
assert.match(ledgerSql, /public\.pos_is_owner\(\)/i);
assert.match(ledgerSql, /i\.received_at between p_from and p_to/i);

const attentionSql = extractBlock(/create or replace function public\.rpc_owner_attention/i);
assert.match(attentionSql, /public\.pos_is_owner\(\)/i);
for (const field of [
  "'pendingHandoverReviews'",
  "'disputedHandovers'",
  "'sfPendingCount'",
  "'repairsReadyCount'",
  "'lowStockCount'",
  "'consignmentsPendingCount'",
  "'isClosedToday'",
]) {
  assert.ok(attentionSql.includes(field), `rpc_owner_attention missing ${field}`);
}

const backupSql = extractBlock(/create or replace function public\.rpc_export_backup/i);
assert.match(backupSql, /public\.pos_is_owner\(\)/i);
assert.match(backupSql, /- 'device_key_hash'/);
assert.match(backupSql, /- 'deviceToken'/);
for (const table of [
  "profiles",
  "categories",
  "topup_carriers",
  "products",
  "sf_orders",
  "device_units",
  "sales",
  "sale_items",
  "repair_jobs",
  "topup_wallet_entries",
  "topup_wallet_openings",
  "expenses",
  "shop_income",
  "day_closings",
  "sf_commission_receipts",
  "consignments",
  "ucom_cash_book",
  "ucom_cash_operations",
  "ucom_cash_movements",
  "ucom_cash_sources",
  "ucom_cash_handovers",
  "ucom_cash_closings",
  "ucom_cash_origins",
  "ucom_cash_allocations",
  "ucom_cash_reminder_config",
  "ucom_cash_reminder_delivery",
]) {
  assert.ok(backupSql.includes(`'${table}'`), `rpc_export_backup missing table ${table}`);
}

// 8b. rpc_update_repair_details (ADR 0010/0026: member-safe non-cost fields only)
const repairDetailsSql = extractBlock(/create or replace function public\.rpc_update_repair_details/i);
assert.match(repairDetailsSql, /public\.pos_is_member\(\)/i);
assert.match(repairDetailsSql, /not in \('pending',\s*'in_progress',\s*'ready'\)/i);
assert.doesNotMatch(repairDetailsSql, /part_cost/i, "rpc_update_repair_details must never touch or return part_cost");

// 9. Every SECURITY DEFINER function in the migration must pin search_path = ''
const fnHeaders = [...sql.matchAll(/create or replace function public\.(\w+)\([^)]*\)[\s\S]*?as \$\$/gi)];
assert.ok(fnHeaders.length >= 14, `Expected >= 14 functions in migration, found ${fnHeaders.length}`);
for (const match of fnHeaders) {
  const fnName = match[1];
  const header = match[0];
  assert.match(header, /security definer/i, `${fnName} must be SECURITY DEFINER`);
  assert.match(header, /set search_path = ''/i, `${fnName} must set search_path = ''`);
}

console.log(`production-upgrade-p0.check ok (${fnHeaders.length} SECURITY DEFINER functions verified)`);
