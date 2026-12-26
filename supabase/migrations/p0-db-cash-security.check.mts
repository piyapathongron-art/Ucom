import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const sqlPath = fileURLToPath(
  new URL("./20261224120000_p0_db_cash_security.sql", import.meta.url),
);
const sql = readFileSync(sqlPath, "utf8");

function extractBlock(startPattern: RegExp, endMarker = "grant execute"): string {
  const startMatch = sql.match(startPattern);
  assert.ok(startMatch && startMatch.index !== undefined, `Missing block matching ${startPattern}`);
  const rest = sql.slice(startMatch.index);
  const endIdx = rest.indexOf(endMarker);
  return endIdx >= 0 ? rest.slice(0, endIdx + endMarker.length + 80) : rest;
}

// 1. Categories member read RLS; must NOT overwrite rpc_upsert_product / rpc_upsert_device / rpc_create_sale from 20261125*
assert.match(
  sql,
  /create policy categories_member_read on public\.categories\s+for select to authenticated\s+using \(public\.pos_is_member\(\)\)/i,
);
assert.doesNotMatch(sql, /drop function.*rpc_upsert_product/i, "Must never drop 20261125120000 rpc_upsert_product");
assert.doesNotMatch(sql, /create or replace function public\.rpc_upsert_product/i, "Keep 20261125120000 rpc_upsert_product intact");
assert.doesNotMatch(sql, /create or replace function public\.rpc_upsert_device/i, "Keep 20261125090000 rpc_upsert_device intact");
assert.doesNotMatch(sql, /create or replace function public\.rpc_create_sale/i, "Keep 20261125* rpc_create_sale intact");

// 2. v_pos_stock restores coalesce(d.sale_price, d.list_price)
const stockViewSql = extractBlock(/create or replace view public\.v_pos_stock/i, "grant select on public.v_pos_stock");
assert.match(stockViewSql, /coalesce\(d\.sale_price,\s*d\.list_price\)/i);

// 3. v_pos_catalog adds acquisition column & rpc_pos_tab_counts exists
const catalogViewSql = extractBlock(/create or replace view public\.v_pos_catalog/i, "grant select on public.v_pos_catalog");
assert.match(catalogViewSql, /null::text\s+as acquisition/i);
assert.match(catalogViewSql, /d\.acquisition::text/i);
assert.match(catalogViewSql, /d\.acquisition <> 'consigned_in'/i);
const tabCountsSql = extractBlock(/create or replace function public\.rpc_pos_tab_counts\(\)/i);
assert.match(tabCountsSql, /public\.pos_is_member\(\)/i);

// 4. 6-table privilege hardening (named tables only, never blanket schema revoke)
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
  assert.match(anonRevokeMatch[0], new RegExp(`public\\.${table}\\b`));
  assert.match(authRevokeMatch[0], new RegExp(`public\\.${table}\\b`));
}

// 5. Cash Book (ADR 0035): custodian_id, no FOR UPDATE on rpc_cash_status, rpc_cash_meta, deviceToken redaction, rebind_device
assert.match(
  sql,
  /alter table public\.ucom_cash_handovers\s+add column if not exists custodian_id uuid references public\.profiles\(id\)/i,
);
assert.match(extractBlock(/create or replace function public\.ucom_cash_can_evidence/i), /h\.custodian_id = auth\.uid\(\)/i);

const cashStatusSql = extractBlock(/create or replace function public\.rpc_cash_status\(\)/i);
assert.doesNotMatch(cashStatusSql, /\bfor update\b/i, "rpc_cash_status must NOT hold FOR UPDATE");
assert.match(cashStatusSql, /'staffMembers'/);

const cashMetaSql = extractBlock(/create or replace function public\.rpc_cash_meta\(\)/i);
assert.doesNotMatch(cashMetaSql, /\bfor update\b/i, "rpc_cash_meta must NOT hold FOR UPDATE");

const cashExecuteSql = extractBlock(/create or replace function public\.rpc_cash_execute\(/i);
assert.match(cashExecuteSql, /p_payload - 'deviceToken'/);
assert.match(cashExecuteSql, /'rebind_device'/);
assert.match(cashExecuteSql, /confirmNoPendingBills/i);
assert.match(cashExecuteSql, /if p_action = 'close' then/i, "ADR 0031: pause gate applies only to close");
assert.match(
  cashExecuteSql,
  /receiving_account = case when v_method = 'cash' then null else receiving_account end/i,
);

// 6. Backup includes sf_dealer_entries & redacts secrets; rpc_update_repair_details never touches part_cost
const backupSql = extractBlock(/create or replace function public\.rpc_export_backup/i);
assert.match(backupSql, /public\.pos_is_owner\(\)/i);
assert.match(backupSql, /'sf_dealer_entries'/);
assert.match(backupSql, /- 'device_key_hash'/);
assert.match(backupSql, /- 'deviceToken'/);

const repairDetailsSql = extractBlock(/create or replace function public\.rpc_update_repair_details/i);
assert.match(repairDetailsSql, /public\.pos_is_member\(\)/i);
assert.doesNotMatch(repairDetailsSql, /part_cost/i);

// 7. Every SECURITY DEFINER function pins search_path = ''
const fnHeaders = [...sql.matchAll(/create or replace function public\.(\w+)\([^)]*\)[\s\S]*?as \$\$/gi)];
assert.ok(fnHeaders.length >= 13, `Expected >= 13 functions, found ${fnHeaders.length}`);
for (const match of fnHeaders) {
  assert.match(match[0], /security definer/i, `${match[1]} must be SECURITY DEFINER`);
  assert.match(match[0], /set search_path = ''/i, `${match[1]} must pin search_path = ''`);
}

console.log(`p0-db-cash-security.check ok (${fnHeaders.length} SECURITY DEFINER functions verified)`);
