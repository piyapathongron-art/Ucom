-- 01-preflight.sql: READ ONLY. Run before backup & apply of 20261224120000_p0_db_cash_security.sql.
-- Every row must return ok = true before proceeding.

select 'prior migrations recorded (20261017 + 20261125 + 20261201)' as check_name,
       count(*) = 5 as ok
  from supabase_migrations.schema_migrations
 where version in (
   '20261017090000',
   '20261125090000',
   '20261125120000',
   '20261125150000',
   '20261201090000'
 )
union all
select 'target migration 20261224120000 not yet recorded',
       count(*) = 0
  from supabase_migrations.schema_migrations
 where version = '20261224120000'
union all
select 'ucom_cash_book table exists',
       to_regclass('public.ucom_cash_book') is not null
union all
select 'sf_dealer_entries table exists (ADR 0034)',
       to_regclass('public.sf_dealer_entries') is not null
union all
select 'rpc_upsert_product keeps 20261125120000 expected_qty guard',
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = 'rpc_upsert_product'
            and p.prosrc like '%expected_qty%'
       )
union all
select 'rpc_upsert_device keeps 20261125090000 lifecycle guard',
       exists (
         select 1
           from pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and p.proname = 'rpc_upsert_device'
            and p.prosrc like '%in_stock%'
       )
order by ok, check_name;
