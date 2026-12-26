-- 03-delete-test-data.sql: PERMANENTLY deletes the 20 e2e rows listed in
-- docs/pos/plan-e2e-test-data-cleanup-2026-12-01.md, section 1. Run 02 first.
-- A row goes only if its id AND its test marker match. A wrong count, a leftover test row or a
-- foreign key raises an error, and then nothing is deleted.
begin;
set local lock_timeout = '5s';
-- the cash guard lets only the service role delete test rows; the setting ends with this transaction
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $delete$
declare
  v_count integer;
begin
  delete from public.consignments
   where counterparty_name like 'ZZTEST%'
     and id in (
       'a6d025c9-4447-441b-9b41-ffee6843dbe6',
       'e49b04f3-7ade-45c0-80dd-fb9537b1999f',
       'd401bcee-71bb-468d-83a3-8368320b377b'
     );
  get diagnostics v_count = row_count;
  if v_count <> 3 then raise exception 'STOP: consignments deleted %, expected 3', v_count; end if;

  delete from public.device_units
   where model_name like 'ZZTEST%'
     and id in (
       '7baba000-f0bf-41a3-832f-f4ecf3d54184',
       '6724eac7-97f8-4ed5-b6da-298404125da2',
       '6880fa2a-3643-466c-a107-54277d48dc3e',
       '5502073a-e40b-421e-a286-18581373d37d',
       'adf8d79b-c974-4176-bb6b-10c53441d766',
       'a6c976ca-cf52-48fa-9e31-cdc433e1795b',
       '4ecfb6bc-d1d7-4b1c-97f0-40d649c7c572'
     );
  get diagnostics v_count = row_count;
  if v_count <> 7 then raise exception 'STOP: device_units deleted %, expected 7', v_count; end if;

  delete from public.sf_orders
   where order_no like 'TEST-SF%'
     and id in (
       'f5ddfdd2-14ed-40ce-b85c-04e879ce0bc2',
       '640a899a-5e66-4872-ac51-7c713fdd4d3c',
       '57000e6e-66e4-45b1-9710-15f9b9d9388f',
       '04c78d92-110d-4f08-9eef-a67f2b3fe9cd'
     );
  get diagnostics v_count = row_count;
  if v_count <> 4 then raise exception 'STOP: sf_orders deleted %, expected 4', v_count; end if;

  delete from public.repair_jobs
   where customer_name like 'ZZTEST%'
     and id in (
       '17ed97c7-e347-4561-a49a-7d95533549e7',
       '7e75b16b-46f5-4932-b4fe-862ef05da82f',
       '7f6ca343-2100-4667-93aa-99bfc932699c',
       '565a905b-fbcb-47ba-b7d2-218c03105da0',
       '2378623d-ec1b-42be-854f-804184106c4c',
       '90423123-037b-4662-9892-28819d87476f'
     );
  get diagnostics v_count = row_count;
  if v_count <> 6 then raise exception 'STOP: repair_jobs deleted %, expected 6', v_count; end if;

  if exists (select 1 from public.consignments where counterparty_name like 'ZZTEST%')
     or exists (select 1 from public.device_units where model_name like 'ZZTEST%')
     or exists (select 1 from public.sf_orders where order_no like '%TEST-SF%')
     or exists (select 1 from public.repair_jobs where customer_name like 'ZZTEST%') then
    raise exception 'STOP: there are test rows that are not on the list, review them first';
  end if;
end
$delete$;
commit;

-- Expected: 0, 0, 0, 0
select (select count(*) from public.consignments where counterparty_name like 'ZZTEST%') as consignments,
       (select count(*) from public.device_units where model_name like 'ZZTEST%') as device_units,
       (select count(*) from public.sf_orders where order_no like '%TEST-SF%') as sf_orders,
       (select count(*) from public.repair_jobs where customer_name like 'ZZTEST%') as repair_jobs;
