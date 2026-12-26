-- Migration 20261201090000_cash_guard_e2e_purge.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- rows are inserted while the cash book is still closed, then the book opens
insert into public.repair_jobs (id, customer_name, device_desc, quoted_price, part_cost) values
  ('00000000-0000-4000-8000-0000000000b1', 'ZZTEST-customer-1', 'ZZTEST-device-1', 500, null),
  ('00000000-0000-4000-8000-0000000000b2', 'ZZTEST-customer-2', 'ZZTEST-device-2', 500, 100),
  ('00000000-0000-4000-8000-0000000000b3', 'Real customer', 'Phone', 500, null),
  ('00000000-0000-4000-8000-0000000000b4', 'ZZTEST-customer-4', 'ZZTEST-device-4', 500, null);
insert into public.device_units (id, imei, model_name, acquisition, list_price, cost) values
  ('00000000-0000-4000-8000-0000000000c1', 'ZZTEST-IMEI-1', 'ZZTEST-CONS-1', 'purchased', 1000, 500);
insert into public.consignments (id, device_unit_id, imei_snapshot, model_snapshot, direction, counterparty_name, status, listed_price) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1', 'ZZTEST-IMEI-1', 'ZZTEST-CONS-1', 'out', 'ZZTEST-PARTNER-1', 'returned', 1000);
update public.ucom_cash_book set epoch = gen_random_uuid(), opened_at = now();

-- a signed-in shop account still gets the money-history refusal
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(
  $$ delete from public.repair_jobs where id = '00000000-0000-4000-8000-0000000000b4' $$,
  '42501', null, 'an authenticated delete of a ZZTEST job is refused');

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select lives_ok(
  $$ delete from public.repair_jobs where id = '00000000-0000-4000-8000-0000000000b1' $$,
  'the service role deletes a ZZTEST job with no money');
select is((select count(*)::int from public.repair_jobs where id = '00000000-0000-4000-8000-0000000000b1'), 0,
  'the ZZTEST job is gone');
select throws_ok(
  $$ delete from public.repair_jobs where id = '00000000-0000-4000-8000-0000000000b2' $$,
  '42501', null, 'a ZZTEST job with a part cost is refused');
select throws_ok(
  $$ delete from public.repair_jobs where id = '00000000-0000-4000-8000-0000000000b3' $$,
  '42501', null, 'a real job is refused even for the service role');
select lives_ok(
  $$ delete from public.consignments where id = '00000000-0000-4000-8000-0000000000d1' $$,
  'the service role deletes a ZZTEST consignment with no payout');
select lives_ok(
  $$ delete from public.device_units where id = '00000000-0000-4000-8000-0000000000c1' $$,
  'its device can then be deleted');

select * from finish();
rollback;
