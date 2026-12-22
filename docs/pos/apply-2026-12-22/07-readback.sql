-- 07-readback.sql: READ ONLY. Run after 06. Every row must say ok = true.
with expected (name, hash) as (
  values
    ('ucom_cash_guard_source', '758ffd500b87d953c5b3390a8bcbbee4'),
    ('rpc_upsert_device', '90564c8c004d5419a98d480fd3c7cad5'),
    ('pos_guard_sf_unpaid_cost', 'c1cfcab23ab7dbe511c0702ce2f93071'),
    ('pos_sf_device_row_valid', 'eed8eff4c2ccb8a282a2db54c3e3f0cb'),
    ('rpc_receive_sf_order', '9c4c14d05229ee04f3e545b7ffd7aa56'),
    ('rpc_update_sf_order', '70ff787e32e2f4879217c65ae5759720'),
    ('ucom_cash_guard_repair_collection', '2f2122b2961a6e5f0bba373a205f08e6'),
    ('pos_guard_sale_sold_at', '66a3f2f25778f59727783f095dacb325'),
    ('rpc_close_repair_job', '38b21c9cfb389cc86dfabda33d452541'),
    ('rpc_upsert_product', '63c1904db8dd0390031e49557d0e03e8'),
    ('pos_keep_sf_dealer_entries_append_only', '524b8697c47c37ce8e8a1f80fd9396ef'),
    ('rpc_finance_device', '3ca7d2cd6c59dbf9ed052ccef5c9d26b'),
    ('rpc_sf_dealer_record', '7e35037cb39d5ca5dc8b4091f20fe788'),
    ('rpc_sf_dealer_void', 'b272488986cd76c992fbfb412377f831'),
    ('rpc_set_sf_order_due_date', '54379cf963cf2ee8aecc49a273064e4c')
)
select 'function matches file: ' || e.name as check_name,
       (select string_agg(md5(regexp_replace(p.prosrc, '\s+', '', 'g')), ',') from pg_proc p
         where p.pronamespace = 'public'::regnamespace and p.proname = e.name) is not distinct from e.hash as ok
  from expected e
union all
select 'anon cannot run: ' || p.proname, not has_function_privilege('anon', p.oid, 'execute')
  from pg_proc p join expected e on e.name = p.proname
 where p.pronamespace = 'public'::regnamespace
union all
select 'shop accounts can run: ' || p.proname, has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p join expected e on e.name = p.proname
 where p.pronamespace = 'public'::regnamespace and p.proname like 'rpc\_%'
union all
select 'all four migrations are recorded', count(*) = 4
  from supabase_migrations.schema_migrations
 where version in ('20261125090000', '20261125120000', '20261125150000', '20261201090000')
union all
select 'three new triggers exist', count(*) = 3
  from pg_trigger
 where tgname in ('device_units_guard_sf_unpaid_cost', 'sales_guard_sold_at', 'sf_dealer_entries_append_only')
union all
select 'no test phone in the dealer account', count(*) = 0
  from public.sf_dealer_entries s join public.device_units d on d.id = s.device_unit_id
 where d.model_name like 'ZZTEST%'
 order by ok, check_name;
