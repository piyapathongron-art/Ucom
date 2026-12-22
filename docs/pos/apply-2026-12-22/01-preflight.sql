-- 01-preflight.sql: READ ONLY. Run it again on the day, just before the backup.
-- Every row must say ok = true. Passed on 2026-12-22.
with expected (name, hash) as (
  values
    ('ucom_cash_guard_source', 'f610d9671a068ea041b7040245bbd789'),
    ('rpc_upsert_device', 'b4e31e564e38537ee80bea5736a9944b'),
    ('rpc_receive_sf_order', '7d29383c84b53255e7402b12eb9335af'),
    ('rpc_update_sf_order', '62f6069d895ae2be469e35d4acb8e467'),
    ('ucom_cash_guard_repair_collection', 'bf23360b342efa00b7c67893fd882730'),
    ('rpc_close_repair_job', '6493996fddf3fcc64e66392e6b0c40d9'),
    ('rpc_upsert_product', '937fcfd57373b0a8fcad2abc8d63e50e'),
    ('rpc_finance_device', 'fcffcfef717942b34babb72850d051d7')
)
select 'function unchanged: ' || e.name as check_name,
       (select string_agg(md5(regexp_replace(p.prosrc, '\s+', '', 'g')), ',') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = e.name) is not distinct from e.hash as ok
  from expected e
union all
select 'none of the four migrations is recorded', count(*) = 0
  from supabase_migrations.schema_migrations
 where version in ('20261125090000', '20261125120000', '20261125150000', '20261201090000')
union all
select 'no unpaid SF device breaks the new rules', count(*) = 0
  from public.device_units
 where acquisition = 'sf_credit' and sf_paid_full_at is null
   and (cost is not null or list_price is null or list_price <= 0 or sale_price <= 0)
union all
select 'no NaN in any numeric column', count(*) = 0
  from (
    select (xpath('/row/n/text()', query_to_xml(format(
             'select count(*) as n from public.%I where %I = ''NaN''::numeric', c.table_name, c.column_name), false, true, '')))[1]::text as n
      from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
     where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type = 'numeric'
  ) q where n <> '0'
union all
select 'test rows are exactly 3 / 7 / 4 / 6',
       (select count(*) from public.consignments where counterparty_name like 'ZZTEST%') = 3
   and (select count(*) from public.device_units where model_name like 'ZZTEST%') = 7
   and (select count(*) from public.sf_orders where order_no like '%TEST-SF%') = 4
   and (select count(*) from public.repair_jobs where customer_name like 'ZZTEST%') = 6
 order by ok, check_name;
