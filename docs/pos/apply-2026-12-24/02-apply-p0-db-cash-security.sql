-- 02-apply-p0-db-cash-security.sql: WRITES TO PRODUCTION inside a single transaction.
-- Applies supabase/migrations/20261224120000_p0_db_cash_security.sql and records it in schema_migrations.
-- Always run 01-preflight.sql and a fresh backup first.

\set ON_ERROR_STOP 1

begin;

\ir ../../../supabase/migrations/20261224120000_p0_db_cash_security.sql

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224120000', 'p0_db_cash_security')
on conflict (version) do nothing;

commit;
