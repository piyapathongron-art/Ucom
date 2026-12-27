-- Migration 20261227090000_supplier_payments (ADR 0037, phase 2).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
set local timezone = 'Asia/Bangkok';

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'owner@test.local'),
  ('00000000-0000-4000-8000-000000000002', 'staff@test.local');
insert into public.profiles (id, display_name, role) values
  ('00000000-0000-4000-8000-000000000001', 'Owner', 'owner'),
  ('00000000-0000-4000-8000-000000000002', 'Staff', 'staff');
insert into public.products (id, name, sku, price, qty, cost) values
  ('00000000-0000-4000-8000-0000000000a1', 'Case', 'T-CASE', 300, 10, 50);

create function pg_temp.be(p_n int) returns void language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-8000-00000000000%s","role":"authenticated"}', p_n), true) $$;
create function pg_temp.bill(p_no text, p_lines jsonb, p_extra jsonb default '{}') returns jsonb language sql as
$$ select jsonb_build_object('client_id', gen_random_uuid(), 'supplier_name', 'Shop A', 'bill_no', p_no,
     'bill_date', current_date, 'lines', p_lines) || p_extra $$;
create function pg_temp.phone(p_imei text, p_price text) returns jsonb language sql as
$$ select jsonb_build_object('kind', 'device', 'imei', p_imei, 'name', 'A55', 'unit_price', p_price, 'sell_price', '12000') $$;
create function pg_temp.goods(p_qty int, p_price text) returns jsonb language sql as
$$ select jsonb_build_object('kind', 'product', 'product_id', '00000000-0000-4000-8000-0000000000a1', 'qty', p_qty, 'unit_price', p_price) $$;
create function pg_temp.shop(p_name text) returns uuid language sql as $$ select id from public.v_suppliers where name = p_name $$;
create function pg_temp.entry(p_shop text, p_kind text, p_amount text, p_extra jsonb default '{}') returns jsonb language sql as
$$ select jsonb_build_object('client_id', gen_random_uuid(), 'supplier_id', pg_temp.shop(p_shop), 'kind', p_kind,
     'amount', p_amount, 'entry_date', current_date) || p_extra $$;
create function pg_temp.owed(p_shop text) returns numeric language sql as $$ select balance from public.v_supplier_summary where name = p_shop $$;
create function pg_temp.open_of(p_bill text) returns numeric language sql as $$ select open_amount from public.v_supplier_debts where bill_no = p_bill $$;
create function pg_temp.bill_id(p_bill text) returns uuid language sql as $$ select id from public.v_purchase_bills where bill_no = p_bill $$;
create function pg_temp.send_back(p_bill text, p_name text, p_qty int) returns uuid language sql as
$$ select public.rpc_supplier_return(jsonb_build_object('client_id', gen_random_uuid(), 'qty', p_qty, 'entry_date', current_date,
     'line_id', (select id from public.v_supplier_returnable where bill_no = p_bill and coalesce(imei, name) = p_name))) $$;
create function pg_temp.cash(p_action text, p_payload jsonb) returns uuid language sql as
$$ select (public.rpc_cash_execute(gen_random_uuid(), (public.rpc_cash_meta() ->> 'epoch')::uuid, p_action, p_payload) ->> 'id')::uuid $$;
create function pg_temp.fund(p_fund text) returns numeric language sql as $$ select (public.rpc_cash_status() ->> p_fund)::numeric $$;

set local role authenticated;
select pg_temp.be(1);

-- AC 1: a 45,000 bill with 20,000 paid owes 25,000
select public.rpc_receive_purchase_bill(pg_temp.bill('B1', jsonb_build_array(pg_temp.phone('P1', '20000'), pg_temp.phone('P2', '25000')),
  jsonb_build_object('due_date', current_date + 2)));
select is(pg_temp.owed('Shop A'), 45000.00, 'a new bill is owed in full');
select set_config('t.pay', public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '20000',
  jsonb_build_object('method', 'transfer', 'bill_id', pg_temp.bill_id('B1'), 'client_id', '00000000-0000-4000-9000-000000000001')))::text, true);
select is(pg_temp.owed('Shop A'), 25000.00, 'AC1: 45,000 less 20,000 owes 25,000');
select is(pg_temp.open_of('B1'), 25000.00, 'the bill shows the same open amount');
select is(public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '20000',
  '{"method":"transfer","client_id":"00000000-0000-4000-9000-000000000001"}'))::text, current_setting('t.pay'), 'a repeated save returns the first payment');
select is(pg_temp.owed('Shop A'), 25000.00, 'and pays nothing more');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '25000.01', '{"method":"owner"}')) $$,
  'P0001', 'จ่ายเกินยอดที่ค้างอยู่ (ค้าง 25,000.00 บาท)', 'paying more than is owed is refused');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '-5', '{"method":"owner"}')) $$, null, null, 'a negative payment is refused');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '5')) $$, '22023', null, 'a payment needs a source of money');

-- a loose payment settles the earliest due first, opening balance included
select public.rpc_receive_purchase_bill(pg_temp.bill('B2', jsonb_build_array(pg_temp.goods(10, '100')), jsonb_build_object('due_date', current_date + 1)));
select public.rpc_supplier_record(pg_temp.entry('Shop A', 'opening', '500', jsonb_build_object('entry_date', current_date - 30)));
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop A', 'opening', '1')) $$, 'P0001', null, 'one opening balance per shop');
select public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '1200', '{"method":"owner"}'));
select results_eq($$ select kind, open_amount from public.v_supplier_debts order by coalesce(due_date, debt_date) $$,
  $$ values ('opening', 0.00), ('bill', 300.00), ('bill', 25000.00) $$, '1,200 clears the opening 500 and 700 of the bill due first');
select is((public.rpc_owner_attention() ->> 'supplierDueCount')::int, 2, 'both open bills are due within three days');

-- returns: product average, bill total, limits
select is((select cost from public.v_pos_stock where code = 'T-CASE'), 75.00, '10 at 50 and 10 at 100 average 75');
select set_config('t.ret', pg_temp.send_back('B2', 'Case', 10)::text, true);
select results_eq($$ select qty, cost from public.v_pos_stock where code = 'T-CASE' $$, $$ values (10, 50.00) $$, 'returning the 100s leaves the 50s');
select throws_ok($$ select pg_temp.send_back('B2', 'Case', 1) $$, 'P0001', null, 'cannot return more than the bill had');
select is(pg_temp.owed('Shop A'), 24300.00, 'the return lowers the debt by 1,000 and the 700 already paid moves on');
select throws_ok(format($$ select public.rpc_cancel_purchase_bill(%L, 'x') $$, pg_temp.bill_id('B2')), 'P0001', null, 'a bill with a return cannot be cancelled');
select public.rpc_supplier_void(current_setting('t.ret')::uuid, 'wrong');
select results_eq($$ select qty, cost from public.v_pos_stock where code = 'T-CASE' $$, $$ values (20, 75.00) $$, 'voiding the return brings the stock back');
select is(pg_temp.owed('Shop A'), 25300.00, 'and the debt');
select throws_ok(format($$ select public.rpc_supplier_void(%L, 'again') $$, current_setting('t.ret')), 'P0001', null, 'cannot void twice');

-- AC 3: a phone returned from a fully paid bill becomes credit
select public.rpc_receive_purchase_bill(pg_temp.bill('C1', jsonb_build_array(pg_temp.phone('C1', '1000'), pg_temp.phone('C2', '1000'), pg_temp.phone('C3', '1000')),
  '{"supplier_name":"Shop C","discount":"100"}'));
select public.rpc_supplier_record(pg_temp.entry('Shop C', 'payment', '2900', jsonb_build_object('method', 'transfer', 'bill_id', pg_temp.bill_id('C1'))));
select pg_temp.send_back('C1', 'C1', 1);
select is(pg_temp.owed('Shop C'), -966.67, 'AC3: the returned phone is credit with that shop');
select is((select count(*)::int from public.v_pos_stock where code = 'C1' and status = 'in_stock'), 0, 'the phone left the stock');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop C', 'refund', '966.68', '{"method":"transfer"}')) $$, 'P0001', null, 'a refund cannot exceed the credit');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop C', 'refund', '10', '{"method":"cash"}')) $$, '22023', null, 'a refund cannot go into the drawer');
select public.rpc_receive_purchase_bill(pg_temp.bill('C2', jsonb_build_array(pg_temp.phone('C9', '500')), '{"supplier_name":"Shop C"}'));
select is(pg_temp.open_of('C2'), 0.00, 'credit settles the next bill');
select public.rpc_supplier_record(pg_temp.entry('Shop C', 'refund', '466.67', '{"method":"transfer"}'));
select is(pg_temp.owed('Shop C'), 0.00, 'the refund uses up the credit');
select pg_temp.send_back('C1', 'C2', 1);
select pg_temp.send_back('C1', 'C3', 1);
select is((select sum(-debt_change) from public.v_supplier_ledger where kind = 'return' and bill_no = 'C1'), 2900.00, 'returning a whole bill gives back exactly its total');

-- a settled bill stays settled when a new bill is due earlier
select public.rpc_receive_purchase_bill(pg_temp.bill('E1', jsonb_build_array(pg_temp.phone('E1', '900')), jsonb_build_object('supplier_name', 'Shop E', 'due_date', current_date + 9)));
select public.rpc_supplier_record(pg_temp.entry('Shop E', 'payment', '900', '{"method":"owner"}'));
select public.rpc_receive_purchase_bill(pg_temp.bill('E2', jsonb_build_array(pg_temp.phone('E2', '400')), jsonb_build_object('supplier_name', 'Shop E', 'due_date', current_date + 1)));
select is(pg_temp.open_of('E1') || '/' || pg_temp.open_of('E2'), '0.00/400.00', 'the new bill is the one still owed');
select is((select sum(d.open_amount) from public.v_supplier_debts d), (select sum(greatest(balance, 0)) from public.v_supplier_summary), 'open debts add up to the balances');

-- editing and cancelling a paid bill
select throws_ok(format($$ select public.rpc_update_purchase_bill(pg_temp.bill('B1', '[]', '{"id":"%s","supplier_name":"Shop Z"}') || jsonb_build_object('lines',
  (select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'imei', imei, 'name', name, 'unit_price', unit_price, 'sell_price', '1')) from public.v_purchase_bill_lines where bill_no = 'B1'))) $$,
  pg_temp.bill_id('B1')), 'P0001', 'บิลนี้จ่ายเงินหรือคืนของแล้ว จึงเปลี่ยนร้านไม่ได้ ให้ยกเลิกรายการจ่ายหรือคืนก่อน', 'a paid bill keeps its shop');
select public.rpc_receive_purchase_bill(pg_temp.bill('D1', jsonb_build_array(pg_temp.phone('D1', '700')), '{"supplier_name":"Shop D"}'));
select public.rpc_supplier_record(pg_temp.entry('Shop D', 'payment', '700', jsonb_build_object('method', 'owner', 'bill_id', pg_temp.bill_id('D1'))));
select public.rpc_cancel_purchase_bill(pg_temp.bill_id('D1'), 'typo');
select is(pg_temp.owed('Shop D'), -700.00, 'money paid on a cancelled bill stays as credit');
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop D', 'adjustment', '-5')) $$, 'P0001', null, 'an adjustment needs a reason');

-- AC 2: cash leaves the cash book; expenses and profit do not move
reset role;
update public.ucom_cash_book set activation_ready = true;
set local role authenticated;
select public.rpc_cash_execute(gen_random_uuid(), null, 'open', jsonb_build_object('drawer', '5000', 'pending', '8000', 'device', gen_random_uuid(),
  'deviceToken', repeat('a', 64), 'queueDrained', true, 'physicallyPaused', true, 'reason', 'test'));
select set_config('t.report', public.rpc_report_summary(current_date, current_date)::text, true);
select set_config('t.expenses', (public.rpc_close_day_summary(current_date) ->> 'cashExpenses'), true);
select set_config('t.send', (public.rpc_close_day_summary(current_date) ->> 'toSend'), true);
select throws_ok($$ select public.rpc_supplier_record(pg_temp.entry('Shop A', 'payment', '100', '{"method":"cash"}')) $$, '42501', null, 'cash cannot bypass the cash book');
select set_config('t.cash', pg_temp.cash('supplier_pay', jsonb_build_object('fund', 'drawer', 'entry', pg_temp.entry('Shop A', 'payment', '3000', '{"method":"cash"}')))::text, true);
select is(pg_temp.fund('drawer'), 2000.00, 'AC2: the drawer is down by what was paid');
select is(pg_temp.owed('Shop A'), 22300.00, 'and so is the debt');
select is(public.rpc_report_summary(current_date, current_date)::text, current_setting('t.report'), 'AC2: the profit report has not moved');
select is((public.rpc_close_day_summary(current_date) ->> 'cashExpenses'), current_setting('t.expenses'), 'AC2: it is not an expense');
select is((public.rpc_close_day_summary(current_date) ->> 'toSend')::numeric, current_setting('t.send')::numeric - 3000, 'closing the day expects 3,000 less cash');
select throws_ok($$ select pg_temp.cash('supplier_pay', jsonb_build_object('fund', 'drawer', 'entry', pg_temp.entry('Shop A', 'payment', '2001', '{"method":"cash"}'))) $$,
  'P0001', null, 'cannot pay more cash than the fund holds');
select is(pg_temp.owed('Shop A'), 22300.00, 'and the refused payment is not recorded');
select throws_ok(format($$ select public.rpc_supplier_void(%L, 'x') $$, current_setting('t.cash')), '42501', null, 'voiding cash cannot bypass the cash book either');
select pg_temp.cash('supplier_void', jsonb_build_object('id', current_setting('t.cash'), 'reason', 'wrong amount'));
select is(pg_temp.fund('drawer'), 5000.00, 'voiding puts the cash back');
select is(pg_temp.owed('Shop A'), 25300.00, 'and the debt back');
select set_config('t.cash', pg_temp.cash('supplier_pay', jsonb_build_object('fund', 'pending', 'entry', pg_temp.entry('Shop A', 'payment', '3000', '{"method":"cash"}')))::text, true);
select is(pg_temp.fund('pending'), 5000.00, 'the pending fund can pay too');
select pg_temp.cash('supplier_void', jsonb_build_object('id', current_setting('t.cash'), 'reason', 'x'));
select is(pg_temp.fund('available'), 8000.00, 'and gets its money back');

-- AC 5: a person is paid in full or not at all
create function pg_temp.person(p_no text, p_payment jsonb) returns jsonb language sql as
$$ select pg_temp.bill(p_no, jsonb_build_array(pg_temp.phone(p_no, '4000')),
     '{"supplier_name":"Somchai","supplier_type":"person","supplier_phone":"0811112222"}') || jsonb_build_object('payment', p_payment) $$;
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.person('W1', '{"method":"transfer","amount":"3000"}')) $$,
  'P0001', 'ซื้อจากบุคคลทั่วไปต้องจ่ายเต็มจำนวน 4,000.00 บาท', 'AC5: part payment is refused');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.person('W1', null)) $$, 'P0001', null, 'AC5: no payment is refused');
select is((select count(*)::int from public.v_pos_stock where code = 'W1'), 0, 'and the phone did not come in');
select set_config('t.w', pg_temp.cash('supplier_buy', jsonb_build_object('fund', 'drawer', 'bill', pg_temp.person('W2', '{"method":"cash","amount":"4000"}')))::text, true);
select results_eq($$ select type, balance from public.v_supplier_summary where name = 'Somchai' $$, $$ values ('person', 0.00) $$, 'paid in full, nothing owed');
select is(pg_temp.fund('drawer'), 1000.00, 'cash for the used phone left the drawer');
select throws_ok(format($$ select pg_temp.cash('supplier_void', jsonb_build_object('id', (select id from public.v_supplier_ledger where kind = 'payment' and bill_no = 'W2'), 'reason', 'x')) $$),
  'P0001', null, 'a person cannot be left unpaid');
select pg_temp.cash('supplier_cancel', jsonb_build_object('id', current_setting('t.w'), 'reason', 'x'));
select is(pg_temp.fund('drawer'), 5000.00, 'cancelling the bill puts the cash back');
select is(pg_temp.owed('Somchai'), 0.00, 'and leaves no balance');

-- an old debt with a shop that has no bill here yet
select public.rpc_supplier_record(jsonb_build_object('client_id', gen_random_uuid(), 'supplier_name', 'Shop Old', 'kind', 'opening', 'amount', '9000', 'entry_date', current_date));
select is(pg_temp.owed('Shop Old'), 9000.00, 'an opening balance can add the shop');

-- renaming
select public.rpc_update_supplier(pg_temp.shop('Shop D'), 'Shop Dee', '021112222');
select is((select phone from public.v_supplier_summary where name = 'Shop Dee'), '021112222', 'the owner can rename a shop');
select throws_ok($$ select public.rpc_update_supplier(pg_temp.shop('Shop Dee'), 'shop a', null) $$, 'P0001', 'มีร้านชื่อนี้อยู่แล้ว', 'two shops cannot share a name');

-- AC 4: staff see no balance, by view, table or command
select set_config('t.shop', pg_temp.shop('Shop A')::text, true);
select set_config('t.line', (select id::text from public.v_supplier_returnable limit 1), true);
select pg_temp.be(2);
select is((select count(*)::int from public.v_supplier_summary) + (select count(*)::int from public.v_supplier_debts)
  + (select count(*)::int from public.v_supplier_ledger) + (select count(*)::int from public.v_supplier_returnable), 0, 'AC4: staff read nothing from the four views');
select is((select count(*)::int from public.pos_supplier_open_debts()), 0, 'AC4: nor from the function behind them');
select throws_ok($$ select * from public.supplier_entries $$, '42501', null, 'AC4: the table is not readable');
select throws_ok(format($$ select public.rpc_supplier_record('{"supplier_id":"%s","client_id":"%s","kind":"payment","amount":"1","method":"owner"}') $$, current_setting('t.shop'), gen_random_uuid()), '42501', null, 'AC4: staff cannot pay');
select throws_ok(format($$ select public.rpc_supplier_return('{"line_id":"%s","client_id":"%s","qty":1}') $$, current_setting('t.line'), gen_random_uuid()), '42501', null, 'AC4: staff cannot return');
select throws_ok($$ select public.rpc_supplier_void(gen_random_uuid(), 'x') $$, '42501', null, 'AC4: staff cannot void');
select throws_ok(format($$ select public.rpc_update_supplier(%L, 'x', null) $$, current_setting('t.shop')), '42501', null, 'AC4: staff cannot rename');
select throws_ok($$ select pg_temp.cash('supplier_pay', '{"fund":"drawer"}') $$, '42501', 'เฉพาะเจ้าของร้าน', 'AC4: nor through the cash book');
select throws_ok($$ select public.rpc_receive_purchase_bill(pg_temp.person('W3', '{"method":"transfer","amount":"4000"}')) $$, '42501', null, 'staff cannot buy from a person');
select is((select count(*)::int from public.v_suppliers where phone is not null), 0, 'staff do not see phone numbers');
select lives_ok($$ select public.rpc_receive_purchase_bill(pg_temp.bill('S1', jsonb_build_array(pg_temp.phone('S1', '100')))) $$, 'staff still receive a shop bill');

reset role;
select throws_ok($$ delete from public.supplier_entries $$, '42501', null, 'history cannot be deleted');
select throws_ok($$ update public.supplier_entries set amount = amount + 1 $$, '42501', null, 'or rewritten');
select pg_temp.be(1);
select ok((public.rpc_export_backup() -> 'tables') ? 'supplier_entries', 'backup has the new table');

select * from finish();
rollback;
