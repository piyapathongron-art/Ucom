-- 03-readback.sql: READ ONLY. Run immediately after 02-apply-p0-db-cash-security.sql.
-- Every row must return ok = true.

with expected_rpcs (name) as (
  values
    ('rpc_pos_tab_counts'),
    ('rpc_cash_status'),
    ('rpc_cash_meta'),
    ('rpc_cash_execute'),
    ('rpc_report_summary'),
    ('rpc_close_day_summary'),
    ('rpc_ledger_totals'),
    ('rpc_owner_attention'),
    ('rpc_export_backup'),
    ('rpc_update_repair_details')
),
hardened_tables (name) as (
  values
    ('categories'),
    ('topup_carriers'),
    ('products'),
    ('sf_orders'),
    ('device_units'),
    ('topup_wallet_entries')
)
select 'migration 20261224120000 recorded' as check_name,
       count(*) = 1 as ok
  from supabase_migrations.schema_migrations
 where version = '20261224120000'
union all
select 'categories_member_read policy exists',
       exists (
         select 1
           from pg_policies
          where schemaname = 'public'
            and tablename = 'categories'
            and policyname = 'categories_member_read'
       )
union all
select 'v_pos_stock uses coalesce(sale_price, list_price)',
       pg_get_viewdef('public.v_pos_stock'::regclass, true) ~* 'coalesce\([^)]*sale_price[^)]*list_price'
union all
select 'v_pos_catalog exposes acquisition column',
       exists (
         select 1
           from information_schema.columns
          where table_schema = 'public'
            and table_name = 'v_pos_catalog'
            and column_name = 'acquisition'
       )
union all
select 'ucom_cash_handovers.custodian_id column exists',
       exists (
         select 1
           from information_schema.columns
          where table_schema = 'public'
            and table_name = 'ucom_cash_handovers'
            and column_name = 'custodian_id'
       )
union all
select 'rpc_cash_status is STABLE with no FOR UPDATE',
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = 'rpc_cash_status'
            and p.provolatile = 's'
            and p.prosrc !~* '\bfor\s+update\b'
       )
union all
select 'rpc_cash_execute redacts deviceToken & keeps ADR 0031',
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = 'rpc_cash_execute'
            and p.prosrc like '%deviceToken%'
            and p.prosrc like '%rebind_device%'
       )
union all
select '20261125120000 rpc_upsert_product still intact',
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = 'rpc_upsert_product'
            and p.prosrc like '%expected_qty%'
       )
union all
select 'authenticated has no TRUNCATE on: ' || t.name,
       not has_table_privilege('authenticated', 'public.' || t.name, 'TRUNCATE')
  from hardened_tables t
union all
select 'anon has no SELECT on: ' || t.name,
       not has_table_privilege('anon', 'public.' || t.name, 'SELECT')
  from hardened_tables t
union all
select 'SECURITY DEFINER + search_path pinned + anon denied: ' || e.name,
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = e.name
            and p.prosecdef = true
            and exists (
              select 1
                from unnest(coalesce(p.proconfig, array[]::text[])) cfg
               where cfg in ('search_path=', 'search_path=""')
            )
            and not has_function_privilege('anon', p.oid, 'execute')
            and has_function_privilege('authenticated', p.oid, 'execute')
       )
  from expected_rpcs e
order by ok, check_name;
