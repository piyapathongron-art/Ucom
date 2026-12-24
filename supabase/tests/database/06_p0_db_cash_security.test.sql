-- Migration 20261224120000_p0_db_cash_security (ADR 0035 + P0 DB/security fixes).
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'owner@test.local'),
  ('00000000-0000-4000-8000-000000000002', 'staffa@test.local'),
  ('00000000-0000-4000-8000-000000000003', 'staffb@test.local'),
  ('00000000-0000-4000-8000-000000000004', 'staffc@test.local');
insert into public.profiles (id, display_name, role) values
  ('00000000-0000-4000-8000-000000000001', 'Owner', 'owner'),
  ('00000000-0000-4000-8000-000000000002', 'Staff A', 'staff'),
  ('00000000-0000-4000-8000-000000000003', 'Staff B', 'staff'),
  ('00000000-0000-4000-8000-000000000004', 'Staff C', 'staff');

insert into public.categories (id, name, sort_order) values
  ('00000000-0000-4000-8000-0000000000c1', 'Case', 1);
insert into public.sf_orders (id, order_no, ordered_at) values
  ('00000000-0000-4000-8000-0000000000f1', 'SO-PGTAP-1', current_date);
insert into public.device_units (id, imei, model_name, acquisition, sf_order_id, list_price, sale_price, status) values
  ('00000000-0000-4000-8000-0000000000d1', '999999999999991', 'Galaxy S', 'sf_credit', '00000000-0000-4000-8000-0000000000f1', 20000, 23900, 'in_stock');

-- 1. 6-table TRUNCATE privilege hardening
select is(
  (select bool_or(has_table_privilege('authenticated', 'public.' || t, 'TRUNCATE'))
     from unnest(array['categories','topup_carriers','products','sf_orders','device_units','topup_wallet_entries']) t),
  false,
  'authenticated has no TRUNCATE privilege on the 6 core tables'
);

-- 2. Staff reads categories, v_pos_stock sale_price, v_pos_catalog acquisition, rpc_pos_tab_counts
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is((select count(*)::int from public.categories), 1, 'staff can read categories via RLS');
select is(
  (select price from public.v_pos_stock where id = '00000000-0000-4000-8000-0000000000d1'),
  23900::numeric,
  'v_pos_stock returns sale_price (23900) over list_price (20000) for SF+ devices'
);
select is(
  (select acquisition from public.v_pos_catalog where id = '00000000-0000-4000-8000-0000000000d1'),
  'sf_credit',
  'v_pos_catalog exposes device acquisition'
);
select is(((public.rpc_pos_tab_counts()) ->> 'device')::int, 1, 'rpc_pos_tab_counts returns device count');

-- 3. Staff updates open repair non-cost details via rpc_update_repair_details (ADR 0010/0026)
select set_config(
  'test.job_id',
  public.rpc_create_repair_job('{"customer_name":"Test","device_desc":"Screen","quoted_price":500}')::text,
  true
);
select lives_ok(
  format($$ select public.rpc_update_repair_details(%L, 650, 'Cracked glass', '0811112222') $$, current_setting('test.job_id')),
  'staff can update non-cost details on an open repair job'
);
reset role;

select is(
  (select quoted_price || '|' || symptom || '|' || customer_phone from public.repair_jobs where id = current_setting('test.job_id')::uuid),
  '650.00|Cracked glass|0811112222',
  'rpc_update_repair_details persisted non-cost fields'
);

-- 4. Cash book: open, deviceToken redaction, rpc_cash_meta, correct clears receiving_account, ADR 0035 custodian & rebind_device
update public.ucom_cash_book set activation_ready = true;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('test.open_op', gen_random_uuid()::text, true);
select lives_ok(
  format(
    $$ select public.rpc_cash_execute(%L::uuid, null, 'open', %L::jsonb) $$,
    current_setting('test.open_op'),
    jsonb_build_object(
      'drawer', '500', 'pending', '1000',
      'device', '20000000-0000-4000-8000-000000000001',
      'deviceToken', repeat('a', 64),
      'queueDrained', true, 'physicallyPaused', true, 'reason', 'pgTAP open'
    )
  ),
  'owner opens cash book'
);
select set_config('test.epoch', (public.rpc_cash_meta() ->> 'epoch'), true);
select public.rpc_cash_pos_ack(
  current_setting('test.epoch')::uuid,
  '20000000-0000-4000-8000-000000000001',
  repeat('a', 64),
  (public.rpc_cash_meta() ->> 'version')::bigint
);
select public.rpc_cash_pos_resume(
  current_setting('test.epoch')::uuid,
  '20000000-0000-4000-8000-000000000001',
  repeat('a', 64)
);

-- Sale with ไทยช่วยไทย -> correct to cash -> receiving_account becomes NULL
select set_config('test.sale_op', gen_random_uuid()::text, true);
select set_config(
  'test.sale_id',
  (public.rpc_cash_execute(
    current_setting('test.sale_op')::uuid,
    current_setting('test.epoch')::uuid,
    'sale',
    jsonb_build_object(
      'device', '20000000-0000-4000-8000-000000000001',
      'deviceToken', repeat('a', 64),
      'payload', jsonb_build_object(
        'client_uuid', current_setting('test.sale_op'),
        'cash_epoch', current_setting('test.epoch'),
        'payment_method', 'transfer',
        'receiving_account', 'ไทยช่วยไทย',
        'items', jsonb_build_array(jsonb_build_object('kind','service','name','Film','qty',1,'unit_price',200,'unit_cost',0,'item_discount',0))
      )
    )
  ) ->> 'id'),
  true
);
select public.rpc_cash_execute(
  gen_random_uuid(),
  current_setting('test.epoch')::uuid,
  'correct',
  jsonb_build_object('table','sales','id',current_setting('test.sale_id'),'amount','200','fund','pending','reason','Paid cash instead')
);
reset role;

select is(
  (select payload ? 'deviceToken' from public.ucom_cash_operations where id = current_setting('test.open_op')::uuid),
  false,
  'deviceToken is redacted before storing in ucom_cash_operations'
);
select is(
  (select receiving_account from public.sales where id = current_setting('test.sale_id')::uuid),
  null::text,
  'correcting a ไทยช่วยไทย transfer sale to cash clears sales.receiving_account'
);

-- Staff A creates handover_days with custodianId = Staff B (without pausing POS per ADR 0031)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config(
  'test.handover_id',
  (public.rpc_cash_execute(
    gen_random_uuid(),
    current_setting('test.epoch')::uuid,
    'handover_days',
    jsonb_build_object(
      'version', (public.rpc_cash_meta() ->> 'version')::bigint,
      'lines', jsonb_build_array(jsonb_build_object(
        'key', ((public.rpc_cash_pending_days(null, null, 100) -> 'lines' -> 0) ->> 'key'),
        'amount', ((public.rpc_cash_pending_days(null, null, 100) -> 'lines' -> 0) ->> 'available')
      )),
      'drawerBeforeDeparture', '0',
      'custodian', 'Staff B',
      'custodianId', '00000000-0000-4000-8000-000000000003',
      'drawerPhysicallySeparated', true
    )
  ) ->> 'id'),
  true
);
select set_config('test.ev_path', '00000000-0000-4000-8000-000000000003/' || current_setting('test.handover_id') || '/' || gen_random_uuid()::text || '.png', true);
select set_config('test.h_amt', ((public.rpc_cash_handover(current_setting('test.handover_id')::uuid)) ->> 'amount'), true);
reset role;

insert into storage.objects (bucket_id, name, metadata)
values ('ucom-cash-evidence', current_setting('test.ev_path'), '{"mimetype":"image/png","size":10}');

-- Staff C (unassigned) cannot upload evidence or settle; Staff B (custodian) can
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is(public.ucom_cash_can_evidence(current_setting('test.ev_path'), true), false, 'unassigned staff C cannot attach evidence');
select throws_ok(
  format(
    $$ select public.rpc_cash_execute(gen_random_uuid(), %L::uuid, 'settle', %L::jsonb) $$,
    current_setting('test.epoch'),
    jsonb_build_object(
      'handoverId', current_setting('test.handover_id'), 'bank', current_setting('test.h_amt'),
      'drawer', '0', 'returned', '0', 'depositedAt', clock_timestamp(),
      'evidencePath', current_setting('test.ev_path'), 'physicallyReturned', true
    )
  ),
  'P0001', null, 'unassigned staff C cannot settle Staff A handover'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is(public.ucom_cash_can_evidence(current_setting('test.ev_path'), true), true, 'assigned custodian Staff B can attach evidence');
select lives_ok(
  format(
    $$ select public.rpc_cash_execute(gen_random_uuid(), %L::uuid, 'settle', %L::jsonb) $$,
    current_setting('test.epoch'),
    jsonb_build_object(
      'handoverId', current_setting('test.handover_id'), 'bank', current_setting('test.h_amt'),
      'drawer', '0', 'returned', '0', 'depositedAt', clock_timestamp(),
      'evidencePath', current_setting('test.ev_path'), 'physicallyReturned', true
    )
  ),
  'assigned custodian Staff B can settle handover'
);

-- rebind_device: refused for staff, allowed for owner
select throws_ok(
  format(
    $$ select public.rpc_cash_execute(gen_random_uuid(), %L::uuid, 'rebind_device', %L::jsonb) $$,
    current_setting('test.epoch'),
    jsonb_build_object('device','20000000-0000-4000-8000-000000000002','deviceToken',repeat('b',64),'reason','x','confirmNoPendingBills',true)
  ),
  '42501', null, 'staff cannot rebind receiving device'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok(
  format(
    $$ select public.rpc_cash_execute(gen_random_uuid(), %L::uuid, 'rebind_device', %L::jsonb) $$,
    current_setting('test.epoch'),
    jsonb_build_object('device','20000000-0000-4000-8000-000000000002','deviceToken',repeat('b',64),'reason','Replaced counter PC','confirmNoPendingBills',true)
  ),
  'owner can rebind receiving device with reason and attestation'
);
select is(public.rpc_cash_meta() ->> 'receivingDevice', '20000000-0000-4000-8000-000000000002', 'rebind_device updated receiving_device');

-- Owner backup includes sf_dealer_entries and strips secrets
select is(
  ((public.rpc_export_backup() -> 'tables') ? 'sf_dealer_entries')
    and (position(repeat('b', 64) in (public.rpc_export_backup())::text) = 0),
  true,
  'rpc_export_backup includes sf_dealer_entries and strips deviceToken'
);
reset role;

select * from finish();
rollback;
