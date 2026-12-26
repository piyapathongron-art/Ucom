-- Migration 20261226150000_purchase_bills (ADR 0037, phase 1).
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'owner@test.local'),
  ('00000000-0000-4000-8000-000000000002', 'staff@test.local'),
  ('00000000-0000-4000-8000-000000000003', 'outsider@test.local');
insert into public.profiles (id, display_name, role) values
  ('00000000-0000-4000-8000-000000000001', 'Owner', 'owner'),
  ('00000000-0000-4000-8000-000000000002', 'Staff', 'staff');
insert into public.products (id, name, sku, price, qty, cost) values
  ('00000000-0000-4000-8000-0000000000a1', 'Case', 'T-CASE', 300, 8, 100),
  ('00000000-0000-4000-8000-0000000000a2', 'Film', 'T-FILM', 200, 5, 0);

create function pg_temp.be(p_n int) returns void language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-8000-00000000000%s","role":"authenticated"}', p_n), true) $$;
-- a bill with the given lines; extra keys override the defaults
create function pg_temp.bill(p_client text, p_lines jsonb, p_extra jsonb default '{}') returns jsonb language sql as
$$ select jsonb_build_object('client_id', '00000000-0000-4000-9000-0000000000' || p_client, 'supplier_name', 'Shop A',
     'bill_date', (now() at time zone 'Asia/Bangkok')::date, 'lines', p_lines) || p_extra $$;
create function pg_temp.phone(p_imei text, p_price text) returns jsonb language sql as
$$ select jsonb_build_object('kind', 'device', 'imei', p_imei, 'name', 'A55', 'unit_price', p_price, 'sell_price', '12000') $$;
create function pg_temp.goods(p_id text, p_qty int, p_price text) returns jsonb language sql as
$$ select jsonb_build_object('kind', 'product', 'product_id', '00000000-0000-4000-8000-0000000000' || p_id, 'qty', p_qty, 'unit_price', p_price) $$;

set local role authenticated;

-- receive: staff, three phones and ten cases in one save
select pg_temp.be(2);
select lives_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('01', jsonb_build_array(
  pg_temp.phone('P1', '10000'), pg_temp.phone('P2', '10000'), pg_temp.phone('P3', '10000'), pg_temp.goods('a1', 10, '120')),
  '{"bill_no":"INV-1"}')) $$, 'staff can receive a bill');
select is((select total from public.v_purchase_bills where bill_no = 'INV-1'), 31200.00, 'total is the paper total');
select is((select device_count::int || '/' || product_qty from public.v_purchase_bills where bill_no = 'INV-1'), '3/10', 'three phones and ten cases');
select results_eq($$ select status, acquisition, cost, price from public.v_pos_stock where code = 'P1' $$,
  $$ values ('in_stock', 'purchased', 10000.00, 12000.00) $$, 'phone is in stock with its cost and price');
select results_eq($$ select qty, cost from public.v_pos_stock where code = 'T-CASE' $$,
  $$ values (18, 111.11) $$, '8 at 100 plus 10 at 120 averages 111.11');

-- a repeated save returns the same bill and adds nothing
select is(public.rpc_receive_purchase_bill(pg_temp.bill('01', jsonb_build_array(pg_temp.goods('a1', 10, '120')))),
  (select id from public.v_purchase_bills where bill_no = 'INV-1'), 'same client_id returns the first bill');
select is((select qty from public.v_pos_stock where code = 'T-CASE'), 18, 'a repeated save adds no stock');

-- one bad line saves nothing
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('02', jsonb_build_array(
  pg_temp.goods('a1', 5, '120'), pg_temp.phone('P9', '9000'), pg_temp.phone('P2', '9000')))) $$,
  'P0001', 'IMEI P2 มีอยู่ในระบบแล้ว ยังไม่ได้บันทึกบิลนี้', 'an IMEI already in the shop is named');
select is((select count(*)::int from public.v_pos_stock where code = 'P9'), 0, 'the other phone was not saved');
select is((select qty from public.v_pos_stock where code = 'T-CASE'), 18, 'the cases were not saved either');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('03', jsonb_build_array(pg_temp.phone('P8', '1')), '{"bill_no":"inv-1"}')) $$,
  'P0001', 'เลขที่บิลนี้ของร้านนี้มีอยู่แล้ว', 'same bill number, same shop');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('04', jsonb_build_array(pg_temp.phone('P8', '-5')))) $$,
  '22023', null, 'negative price refused');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('05', jsonb_build_array(pg_temp.phone('P8', '100')), '{"discount":"101"}')) $$,
  'P0001', null, 'discount above the goods refused');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('06', jsonb_build_array(pg_temp.goods('a1', 1, '1'), pg_temp.goods('a1', 1, '1')))) $$,
  'P0001', null, 'same product on two lines refused');

-- discount and shipping go into cost by value; unknown cost (0) takes the new cost; new goods are added
select lives_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('07', jsonb_build_array(
  pg_temp.phone('Q1', '900'), pg_temp.goods('a2', 5, '10'),
  '{"kind":"product","name":"Cable","sku":"T-CABLE","qty":5,"unit_price":"10","sell_price":"90"}'::jsonb),
  '{"bill_no":"INV-2","supplier_name":" shop a ","discount":"150","shipping":"50"}')) $$, 'bill with discount, shipping and new goods');
select is((select total from public.v_purchase_bills where bill_no = 'INV-2'), 900.00, '1000 - 150 + 50');
select is((select count(*)::int from public.v_suppliers), 1, 'supplier name matches without case or spaces');
select is((select cost from public.v_pos_stock where code = 'Q1'), 810.00, 'phone carries 90% of the adjustment');
select is((select cost from public.v_pos_stock where code = 'T-FILM'), 9.00, 'unknown old cost is not averaged in');
select results_eq($$ select qty, cost, price from public.v_pos_stock where code = 'T-CABLE' $$, $$ values (5, 9.00, 90.00) $$, 'new product was created');

-- permissions
select set_config('test.b1', (select id::text from public.v_purchase_bills where bill_no = 'INV-1'), true);
select set_config('test.b2', (select id::text from public.v_purchase_bills where bill_no = 'INV-2'), true);
select throws_ok($$ select public.rpc_cancel_purchase_bill(current_setting('test.b2')::uuid, 'x') $$, '42501', null, 'staff cannot cancel');
select throws_ok($$ select public.rpc_update_purchase_bill(jsonb_build_object('id', current_setting('test.b2'))) $$, '42501', null, 'staff cannot edit');
select throws_ok($$ select * from public.purchase_bills $$, '42501', null, 'tables are not readable directly');
select pg_temp.be(3);
select is((select count(*)::int from public.v_purchase_bills) + (select count(*)::int from public.v_purchase_bill_lines), 0, 'outsiders see nothing');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('08', jsonb_build_array(pg_temp.phone('Z1', '1')))) $$, '42501', null, 'outsiders cannot receive');

-- edit: P1 to 10,500, drop P3, cases 10 -> 4 at 125
select pg_temp.be(1);
select lives_ok($$ select public.rpc_update_purchase_bill(pg_temp.bill('01', (
    select jsonb_agg(case when imei is not null then jsonb_build_object('id', id, 'kind', kind, 'imei', imei, 'name', name, 'sell_price', sell_price::text,
        'unit_price', case imei when 'P1' then '10500' else unit_price::text end)
      else jsonb_build_object('id', id, 'kind', kind, 'product_id', product_id, 'qty', 4, 'unit_price', '125') end order by position)
    from public.v_purchase_bill_lines where bill_id = current_setting('test.b1')::uuid and imei is distinct from 'P3'),
  jsonb_build_object('id', current_setting('test.b1'), 'bill_no', 'INV-1'))) $$, 'owner can edit');
select results_eq($$ select qty, cost from public.v_pos_stock where code = 'T-CASE' $$, $$ values (12, 108.33) $$, 'cases are recounted from before the bill');
select is((select string_agg(code || '=' || cost, ',' order by code) from public.v_pos_stock where code in ('P1', 'P2', 'P3')), 'P1=10500.00,P2=10000.00', 'P1 changed, P3 gone');
select is((select total from public.v_purchase_bills where bill_no = 'INV-1'), 21000.00, 'total follows the edit');

-- once goods move, the line is locked
reset role;
update public.products set qty = qty - 1 where sku = 'T-CASE';
set local role authenticated;
select is((select string_agg(coalesce(imei, sku), ',') from public.v_purchase_bill_lines where bill_id = current_setting('test.b1')::uuid and is_locked), 'T-CASE', 'only the sold line is locked');
select throws_ok($$ select public.rpc_cancel_purchase_bill(current_setting('test.b1')::uuid, 'typo') $$, 'P0001', null, 'a bill with sold goods cannot be cancelled');

-- cancel puts everything back
select lives_ok($$ select public.rpc_cancel_purchase_bill(current_setting('test.b2')::uuid, 'typo') $$, 'owner can cancel an untouched bill');
select is((select string_agg(code || '=' || qty || '@' || cost, ',' order by code) from public.v_pos_stock where code in ('Q1', 'T-FILM', 'T-CABLE')),
  'T-CABLE=0@0.00,T-FILM=5@0.00', 'phone removed, products back to before');
select ok((public.rpc_export_backup() -> 'tables') ?& array['suppliers', 'purchase_bills', 'purchase_bill_lines'], 'backup has the new tables');

select * from finish();
rollback;
