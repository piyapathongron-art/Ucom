-- Supplier accounts: payments, returns and balances (ADR 0037, phase 2).
-- supplier_entries is append-only: a mistake is voided with a reason, and balances are always computed.
-- Cash payments also go through the cash book (rpc_cash_execute); transfer and owner money do not.

-- Edits one line of an existing function and stops the migration when that line is not there exactly once.
-- Used for the long cash functions, so this file shows only what changes in them.
create function public.pos_patch_function(p_function regprocedure, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_body text := pg_get_functiondef(p_function);
begin
  if (length(v_body) - length(replace(v_body, p_old, ''))) <> length(p_old) then
    raise exception 'pos_patch_function: % does not contain the line exactly once: %', p_function, p_old;
  end if;
  execute replace(v_body, p_old, p_new);
end;
$$;

-- ── suppliers: a shop, or a person who walks in to sell a used phone ─────────
alter table public.suppliers
  add column type  text not null default 'shop' check (type in ('shop', 'person')),
  add column phone text check (length(phone) <= 40),
  add constraint suppliers_person_phone check (type = 'shop' or phone is not null);
drop index public.suppliers_name_once;
create unique index suppliers_shop_once on public.suppliers (lower(btrim(name))) where type = 'shop';
create unique index suppliers_person_once on public.suppliers (lower(btrim(name)), phone) where type = 'person';

alter table public.purchase_bills alter column created_at set default clock_timestamp();

create table public.supplier_entries (
  id           uuid primary key default gen_random_uuid(),
  -- made by the form when it opens, so a repeated save cannot pay twice
  client_id    uuid not null unique,
  supplier_id  uuid not null references public.suppliers (id) on delete restrict,
  kind         text not null check (kind in ('opening', 'payment', 'return', 'refund', 'adjustment')),
  entry_date   date not null,
  amount       numeric(12, 2) not null,
  method       text,
  bill_id      uuid references public.purchase_bills (id) on delete restrict,
  bill_line_id uuid references public.purchase_bill_lines (id) on delete set null,
  qty          int,
  item         text,
  reference    text,
  note         text,
  created_by   uuid references public.profiles (id),
  -- clock time, not transaction time: the order of entries decides which debt money settles
  created_at   timestamptz not null default clock_timestamp(),
  voided_at    timestamptz,
  voided_by    uuid references public.profiles (id),
  void_reason  text,
  check (amount <> 'NaN'::numeric),
  check (case kind when 'adjustment' then amount <> 0 when 'return' then amount >= 0 else amount > 0 end),
  check (case kind when 'payment' then coalesce(method in ('cash', 'transfer', 'owner'), false)
                   when 'refund' then coalesce(method in ('transfer', 'owner'), false)
                   else method is null end),
  check (kind <> 'return' or (bill_id is not null and qty > 0 and item is not null)),
  check (kind <> 'adjustment' or note is not null),
  check ((voided_at is null) = (void_reason is null))
);
create index supplier_entries_supplier on public.supplier_entries (supplier_id, entry_date);
create index supplier_entries_bill on public.supplier_entries (bill_id);
create index supplier_entries_line on public.supplier_entries (bill_line_id);
create unique index supplier_entries_one_opening on public.supplier_entries (supplier_id) where kind = 'opening' and voided_at is null;

alter table public.supplier_entries enable row level security;
revoke all on public.supplier_entries from anon, authenticated;

create function public.pos_supplier_entries_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_op uuid;
begin
  if tg_op = 'DELETE' then
    raise exception 'ลบประวัติบัญชีร้านไม่ได้ ให้ยกเลิกรายการพร้อมเหตุผล' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    -- bill_line_id may only be cleared, when an unlocked line is taken out of its bill
    if to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'bill_line_id']
         <> to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'bill_line_id']
       or (new.bill_line_id is distinct from old.bill_line_id and new.bill_line_id is not null)
       or (old.voided_at is not null and (new.voided_at, new.voided_by, new.void_reason)
             is distinct from (old.voided_at, old.voided_by, old.void_reason)) then
      raise exception 'แก้ประวัติบัญชีร้านไม่ได้ ให้ยกเลิกรายการพร้อมเหตุผล' using errcode = '42501';
    end if;
    if new.voided_at is not distinct from old.voided_at then
      return new;
    end if;
  end if;

  -- cash leaves or comes back only inside a cash-book operation, once the cash book is open
  if new.method is distinct from 'cash' or not exists (select 1 from public.ucom_cash_book where id and epoch is not null) then
    return new;
  end if;
  select id into v_op from public.ucom_cash_operations
   where id = nullif(current_setting('ucom.cash_operation', true), '')::uuid
     and transaction_id = txid_current() and result is null and actor = auth.uid()
     and action in ('supplier_pay', 'supplier_buy', 'supplier_void', 'supplier_cancel');
  if not found then
    raise exception 'เงินสดที่จ่ายร้านต้องบันทึกผ่านสมุดเงินสด กรุณาโหลดหน้าใหม่' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    insert into public.ucom_cash_sources (source_table, source_id, original_operation, last_operation, fund)
    values ('supplier_entries', new.id, v_op, v_op, 'transfer');
  else
    update public.ucom_cash_sources set last_operation = v_op
     where source_table = 'supplier_entries' and source_id = new.id;
    if not found then
      raise exception 'จ่ายไว้ก่อนเปิดสมุดเงินสด ต้องกระทบยอดแยก' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger supplier_entries_guard before insert or update or delete on public.supplier_entries
  for each row execute function public.pos_supplier_entries_guard();

-- ── reading: owner only ──────────────────────────────────────────────────────
-- What is still open on each debt, replayed in the order things were recorded: money tied to a bill settles
-- that bill, the rest settles the earliest due debt open at that moment, and what is left waits as credit.
-- Replaying keeps a settled bill settled when a new bill with an earlier due date arrives.
-- Security definer because the view calls it with the reader's rights; only the owner gets rows.
create function public.pos_supplier_open_debts()
returns table (debt_id uuid, open_amount numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ev         record;
  v_supplier uuid;
  v_ids      uuid[] := '{}';
  v_dues     date[] := '{}';
  v_open     numeric[] := '{}';
  v_credit   numeric := 0;
  v_take     numeric;
  i          int;
begin
  if not public.pos_is_owner() then
    return;
  end if;
  for ev in
    select b.supplier_id, b.created_at, b.id, true as is_debt, coalesce(b.due_date, b.bill_date) as due, b.total as amount, null::uuid as bill_id
      from public.purchase_bills b where b.cancelled_at is null
    union all
    select e.supplier_id, e.created_at, e.id, e.kind = 'opening' or (e.kind = 'adjustment' and e.amount > 0), e.entry_date,
           case when e.kind = 'refund' then -e.amount else abs(e.amount) end,
           b.id
      from public.supplier_entries e
      -- a payment whose bill was cancelled counts as untied money
      left join public.purchase_bills b on b.id = e.bill_id and b.cancelled_at is null
     where e.voided_at is null
     order by 1, 2, 4 desc, 3
  loop
    if ev.supplier_id is distinct from v_supplier then
      return query select * from unnest(v_ids, v_open);
      v_supplier := ev.supplier_id;
      v_ids := '{}'; v_dues := '{}'; v_open := '{}'; v_credit := 0;
    end if;
    if ev.is_debt then
      v_ids := v_ids || ev.id; v_dues := v_dues || ev.due; v_open := v_open || ev.amount;
    else
      v_take := 0;
      i := array_position(v_ids, ev.bill_id);
      if i is not null then
        v_take := least(v_open[i], ev.amount);
        v_open[i] := v_open[i] - v_take;
      end if;
      v_credit := v_credit + ev.amount - v_take;
    end if;
    while v_credit > 0 loop
      select x.n into i from unnest(v_dues, v_open) with ordinality x(due, amount, n) where x.amount > 0 order by x.due, x.n limit 1;
      exit when not found;
      v_take := least(v_open[i], v_credit);
      v_open[i] := v_open[i] - v_take;
      v_credit := v_credit - v_take;
    end loop;
  end loop;
  return query select * from unnest(v_ids, v_open);
end;
$$;

create view public.v_supplier_debts with (security_invoker = false) as
select d.id, d.supplier_id, d.bill_id, d.kind, d.bill_no, d.debt_date, d.due_date, d.total,
       o.open_amount::numeric(12, 2) as open_amount, (d.total - o.open_amount)::numeric(12, 2) as settled_amount,
       case when o.open_amount > 0 then (now() at time zone 'Asia/Bangkok')::date - d.due_date end as days_overdue
  from (
    select b.id, b.supplier_id, b.id as bill_id, 'bill' as kind, b.bill_no, b.bill_date as debt_date, b.due_date, b.total from public.purchase_bills b
    union all
    select e.id, e.supplier_id, null, e.kind, null, e.entry_date, null, e.amount from public.supplier_entries e
  ) d
  join public.pos_supplier_open_debts() o on o.debt_id = d.id
 where public.pos_is_owner();

create view public.v_supplier_ledger with (security_invoker = false) as
select x.*, sum(case when x.voided_at is null then x.debt_change else 0 end) over (
         partition by x.supplier_id order by x.entry_date, x.created_at, x.id)::numeric(12, 2) as balance
  from (
    select b.id, b.supplier_id, 'bill' as kind, b.bill_date as entry_date, b.total as debt_change, null::text as method,
           b.bill_no, null::text as item, null::int as qty, null::text as reference, b.note, b.created_at,
           b.cancelled_at as voided_at, b.cancel_reason as void_reason
      from public.purchase_bills b
    union all
    select e.id, e.supplier_id, e.kind, e.entry_date,
           case when e.kind in ('payment', 'return') then -e.amount else e.amount end,
           e.method, b.bill_no, e.item, e.qty, e.reference, e.note, e.created_at, e.voided_at, e.void_reason
      from public.supplier_entries e
      left join public.purchase_bills b on b.id = e.bill_id
  ) x
 where public.pos_is_owner();

create view public.v_supplier_summary with (security_invoker = false) as
select s.id, s.name, s.type, s.phone,
       coalesce(l.balance, 0)::numeric(12, 2) as balance,
       coalesce(d.overdue_amount, 0)::numeric(12, 2) as overdue_amount,
       d.next_due_date,
       coalesce(l.has_opening, false) as has_opening
  from public.suppliers s
  left join (
    select x.supplier_id, sum(x.debt_change) as balance, bool_or(x.kind = 'opening') as has_opening
      from public.v_supplier_ledger x where x.voided_at is null group by x.supplier_id
  ) l on l.supplier_id = s.id
  left join (
    select x.supplier_id, sum(x.open_amount) filter (where x.days_overdue > 0) as overdue_amount, min(x.due_date) as next_due_date
      from public.v_supplier_debts x where x.open_amount > 0 group by x.supplier_id
  ) d on d.supplier_id = s.id
 where public.pos_is_owner();

create view public.v_supplier_returnable with (security_invoker = false) as
select l.id, b.supplier_id, l.bill_id, b.bill_no, b.bill_date, l.position, l.kind, l.name, l.imei, l.unit_cost,
       case when l.kind = 'device' then (case when d.status = 'in_stock' then 1 else 0 end)
            else greatest(least(l.qty - r.qty, p.qty), 0) end as qty_left
  from public.purchase_bill_lines l
  join public.purchase_bills b on b.id = l.bill_id
  left join public.device_units d on d.id = l.device_unit_id
  left join public.products p on p.id = l.product_id
  cross join lateral (
    select coalesce(sum(e.qty), 0)::int as qty from public.supplier_entries e where e.bill_line_id = l.id and e.voided_at is null
  ) r
 where b.cancelled_at is null and public.pos_is_owner();

-- staff keep the shop names for the bill form; phone numbers are for the owner
create or replace view public.v_suppliers with (security_invoker = false) as
select s.id, s.name, s.type, case when public.pos_is_owner() then s.phone end as phone
  from public.suppliers s where public.pos_is_member();

revoke all on public.v_supplier_debts, public.v_supplier_ledger, public.v_supplier_summary, public.v_supplier_returnable, public.v_suppliers from anon, authenticated;
grant select on public.v_supplier_debts, public.v_supplier_ledger, public.v_supplier_summary, public.v_supplier_returnable, public.v_suppliers to authenticated;

-- ── writing: owner only ──────────────────────────────────────────────────────
create function public.pos_supplier_lock(p_supplier uuid)
returns public.suppliers
language plpgsql
set search_path = ''
as $$
declare
  v_supplier public.suppliers%rowtype;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  select * into v_supplier from public.suppliers where id = p_supplier for update;
  if not found then
    raise exception 'ไม่พบร้านที่ซื้อ' using errcode = 'P0001';
  end if;
  return v_supplier;
end;
$$;

create function public.pos_supplier_check_date(p_date date)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_date is null or p_date > (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'วันที่ต้องไม่เกินวันนี้' using errcode = 'P0001';
  end if;
  return p_date;
end;
$$;

-- Opening balance, payment, refund received, adjustment. Returns move stock, so they have their own command.
create function public.rpc_supplier_record(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id       uuid;
  v_supplier public.suppliers%rowtype;
  v_kind     text := payload ->> 'kind';
  v_method   text := nullif(payload ->> 'method', '');
  v_bill     uuid := nullif(payload ->> 'bill_id', '')::uuid;
  v_note     text := nullif(btrim(payload ->> 'note'), '');
  v_amount   numeric;
  v_owed     numeric;
begin
  -- debts from before this system start with an opening balance, often for a shop that has no bill here yet
  v_supplier := public.pos_supplier_lock(case when v_kind = 'opening' then public.pos_purchase_supplier(payload) else (payload ->> 'supplier_id')::uuid end);
  select id into v_id from public.supplier_entries where client_id = (payload ->> 'client_id')::uuid;
  if found then
    return v_id;
  end if;
  if v_kind is null or v_kind not in ('opening', 'payment', 'refund', 'adjustment') then
    raise exception 'ประเภทรายการไม่ถูกต้อง' using errcode = '22023';
  end if;
  v_amount := public.ucom_cash_money(payload ->> 'amount', v_kind = 'adjustment');
  if v_amount = 0 then
    raise exception 'จำนวนเงินต้องไม่เป็น 0' using errcode = 'P0001';
  end if;
  if v_kind = 'adjustment' and v_note is null then
    raise exception 'การปรับยอดต้องมีเหตุผล' using errcode = 'P0001';
  end if;
  if v_kind = 'opening' and exists (
    select 1 from public.supplier_entries where supplier_id = v_supplier.id and kind = 'opening' and voided_at is null) then
    raise exception 'ร้านนี้มียอดยกมาแล้ว ถ้าผิดให้ยกเลิกรายการเดิมก่อน' using errcode = 'P0001';
  end if;
  if (v_kind = 'payment' and coalesce(v_method, '') not in ('cash', 'transfer', 'owner'))
     or (v_kind = 'refund' and coalesce(v_method, '') not in ('transfer', 'owner')) then
    raise exception 'ต้องเลือกแหล่งเงิน' using errcode = '22023';
  end if;

  select balance into v_owed from public.v_supplier_summary where id = v_supplier.id;
  if v_kind = 'payment' then
    if v_bill is not null then
      select open_amount into v_owed from public.v_supplier_debts where bill_id = v_bill and supplier_id = v_supplier.id;
      if not found then
        raise exception 'ไม่พบบิลนี้ของร้านนี้' using errcode = 'P0001';
      end if;
    end if;
    if v_amount > v_owed then
      raise exception 'จ่ายเกินยอดที่ค้างอยู่ (ค้าง % บาท)', to_char(greatest(v_owed, 0), 'FM999,999,990.00') using errcode = 'P0001';
    end if;
  elsif v_kind = 'refund' and v_amount > -v_owed then
    raise exception 'รับเงินคืนเกินเครดิตที่มีกับร้านนี้ (เครดิต % บาท)', to_char(greatest(-v_owed, 0), 'FM999,999,990.00') using errcode = 'P0001';
  end if;

  insert into public.supplier_entries (client_id, supplier_id, kind, entry_date, amount, method, bill_id, reference, note, created_by)
  values ((payload ->> 'client_id')::uuid, v_supplier.id, v_kind, public.pos_supplier_check_date((payload ->> 'entry_date')::date),
          v_amount, case when v_kind in ('payment', 'refund') then v_method end, case when v_kind = 'payment' then v_bill end,
          nullif(btrim(payload ->> 'reference'), ''), v_note, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Goods sent back: stock and debt go down together, by what the line cost.
create function public.rpc_supplier_return(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid;
  v_line   public.purchase_bill_lines%rowtype;
  v_bill   public.purchase_bills%rowtype;
  v_qty    int;
  v_left   int;
  v_amount numeric;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  select * into v_line from public.purchase_bill_lines where id = (payload ->> 'line_id')::uuid;
  if not found then
    raise exception 'ไม่พบรายการนี้ในบิล กรุณาเปิดใหม่' using errcode = 'P0001';
  end if;
  v_bill := public.pos_purchase_lock_bill(v_line.bill_id);
  select id into v_id from public.supplier_entries where client_id = (payload ->> 'client_id')::uuid;
  if found then
    return v_id;
  end if;
  if coalesce(payload ->> 'qty', '') !~ '^[1-9][0-9]{0,5}$' then
    raise exception 'จำนวนต้องเป็นจำนวนเต็มมากกว่า 0' using errcode = 'P0001';
  end if;
  v_qty := (payload ->> 'qty')::int;
  select qty_left into v_left from public.v_supplier_returnable where id = v_line.id;
  if v_qty > v_left then
    raise exception '% คืนได้ไม่เกิน % (ที่เหลือขายหรือคืนไปแล้ว)', v_line.name, v_left using errcode = 'P0001';
  end if;

  if v_line.kind = 'device' then
    update public.device_units set status = 'returned' where id = v_line.device_unit_id;
  else
    -- take the units out at what they cost, so the average of what stays is right
    update public.products
       set cost = case when qty > v_qty then greatest(round((qty * cost - v_qty * v_line.unit_cost) / (qty - v_qty), 2), 0) else cost end,
           qty = qty - v_qty
     where id = v_line.product_id;
  end if;

  -- unit costs are rounded; the last goods of a bill take whatever is left of its total (ADR 0037 rule 4)
  if (select sum(l.qty) from public.purchase_bill_lines l where l.bill_id = v_bill.id)
     = v_qty + (select coalesce(sum(e.qty), 0) from public.supplier_entries e where e.bill_id = v_bill.id and e.kind = 'return' and e.voided_at is null) then
    v_amount := greatest(v_bill.total - (select coalesce(sum(e.amount), 0) from public.supplier_entries e
                                          where e.bill_id = v_bill.id and e.kind = 'return' and e.voided_at is null), 0);
  else
    v_amount := v_qty * v_line.unit_cost;
  end if;

  insert into public.supplier_entries (client_id, supplier_id, kind, entry_date, amount, bill_id, bill_line_id, qty, item, note, created_by)
  values ((payload ->> 'client_id')::uuid, v_bill.supplier_id, 'return', public.pos_supplier_check_date((payload ->> 'entry_date')::date),
          v_amount, v_bill.id, v_line.id, v_qty, concat_ws(' ', v_line.name, v_line.imei), nullif(btrim(payload ->> 'note'), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create function public.rpc_supplier_void(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry    public.supplier_entries%rowtype;
  v_supplier public.suppliers%rowtype;
  v_line     public.purchase_bill_lines%rowtype;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'ต้องระบุเหตุผลที่ยกเลิก' using errcode = 'P0001';
  end if;
  select * into v_entry from public.supplier_entries where id = p_id;
  if not found then
    raise exception 'ไม่พบรายการนี้' using errcode = 'P0001';
  end if;
  if v_entry.kind = 'return' then
    perform public.pos_purchase_lock_bill(v_entry.bill_id);
  end if;
  v_supplier := public.pos_supplier_lock(v_entry.supplier_id);
  select * into v_entry from public.supplier_entries where id = p_id for update;
  if v_entry.voided_at is not null then
    raise exception 'รายการนี้ถูกยกเลิกแล้ว' using errcode = 'P0001';
  end if;
  if v_supplier.type = 'person' and v_entry.kind = 'payment' then
    raise exception 'ซื้อจากบุคคลทั่วไปต้องจ่ายเต็ม ถ้าบันทึกผิดให้ยกเลิกทั้งบิล เงินที่จ่ายจะถูกยกเลิกให้พร้อมกัน' using errcode = 'P0001';
  end if;

  if v_entry.kind = 'return' then
    select * into v_line from public.purchase_bill_lines where id = v_entry.bill_line_id;
    if v_line.kind = 'device' then
      update public.device_units set status = 'in_stock' where id = v_line.device_unit_id and status = 'returned';
      if not found then
        raise exception '% ถูกเปลี่ยนสถานะไปแล้ว จึงยกเลิกการคืนไม่ได้', v_entry.item using errcode = 'P0001';
      end if;
    else
      update public.products
         set cost = case when qty > 0 then round((qty * cost + v_entry.qty * v_line.unit_cost) / (qty + v_entry.qty), 2) else v_line.unit_cost end,
             qty = qty + v_entry.qty
       where id = v_line.product_id;
    end if;
  end if;

  update public.supplier_entries
     set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
   where id = p_id;
end;
$$;

create function public.rpc_update_supplier(p_id uuid, p_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supplier public.suppliers%rowtype := public.pos_supplier_lock(p_id);
  v_phone    text := nullif(btrim(p_phone), '');
begin
  if coalesce(btrim(p_name), '') = '' or length(btrim(p_name)) > 200 or length(v_phone) > 40 then
    raise exception 'ชื่อหรือเบอร์โทรไม่ถูกต้อง' using errcode = 'P0001';
  end if;
  if v_supplier.type = 'person' and v_phone is null then
    raise exception 'ผู้ขายที่เป็นบุคคลทั่วไปต้องมีเบอร์โทร' using errcode = 'P0001';
  end if;
  update public.suppliers set name = btrim(p_name), phone = v_phone where id = p_id;
exception when unique_violation then
  raise exception 'มีร้านชื่อนี้อยู่แล้ว' using errcode = 'P0001';
end;
$$;

-- ── purchase bills learn about people, payments and returns ──────────────────
-- A returned line is fixed even when the stock happens to look untouched again.
create or replace function public.pos_purchase_line_locked(p_line public.purchase_bill_lines)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.pos_is_member() then true
    when exists (select 1 from public.supplier_entries e where e.bill_line_id = p_line.id and e.voided_at is null) then true
    when p_line.kind = 'device' then
      not exists (select 1 from public.device_units d where d.id = p_line.device_unit_id and d.status = 'in_stock')
      or exists (select 1 from public.sale_items i where i.device_unit_id = p_line.device_unit_id)
      or exists (select 1 from public.consignments c where c.device_unit_id = p_line.device_unit_id)
    else
      not exists (
        select 1 from public.products p
         where p.id = p_line.product_id and p.qty = p_line.qty_after and p.cost = p_line.cost_after)
  end
$$;

create or replace function public.pos_purchase_supplier(payload jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id    uuid := nullif(payload ->> 'supplier_id', '')::uuid;
  v_name  text := btrim(coalesce(payload ->> 'supplier_name', ''));
  v_type  text := coalesce(nullif(payload ->> 'supplier_type', ''), 'shop');
  v_phone text := btrim(coalesce(payload ->> 'supplier_phone', ''));
begin
  if v_id is not null then
    if not exists (select 1 from public.suppliers where id = v_id) then
      raise exception 'ไม่พบร้านที่ซื้อ' using errcode = 'P0001';
    end if;
    return v_id;
  end if;
  if v_name = '' or length(v_name) > 200 then
    raise exception 'ต้องระบุร้านที่ซื้อ' using errcode = 'P0001';
  end if;
  if v_type = 'person' then
    if not public.pos_is_owner() then
      raise exception 'เฉพาะเจ้าของร้านรับซื้อจากบุคคลทั่วไปได้' using errcode = '42501';
    end if;
    if v_phone = '' or length(v_phone) > 40 then
      raise exception 'ต้องระบุเบอร์โทรของผู้ขาย' using errcode = 'P0001';
    end if;
    insert into public.suppliers (name, type, phone, created_by) values (v_name, 'person', v_phone, auth.uid())
    on conflict (lower(btrim(name)), phone) where type = 'person' do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.suppliers where type = 'person' and lower(btrim(name)) = lower(v_name) and phone = v_phone;
    end if;
    return v_id;
  elsif v_type <> 'shop' then
    raise exception 'ประเภทผู้ขายไม่ถูกต้อง' using errcode = '22023';
  end if;
  insert into public.suppliers (name, created_by) values (v_name, auth.uid())
  on conflict (lower(btrim(name))) where type = 'shop' do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.suppliers where type = 'shop' and lower(btrim(name)) = lower(v_name);
  end if;
  return v_id;
end;
$$;

-- A person is paid in full in the same save; a shop is paid from its account.
create function public.pos_supplier_pay_person(p_bill uuid, p_payment jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_bill public.purchase_bills%rowtype;
  v_type text;
begin
  select * into v_bill from public.purchase_bills where id = p_bill;
  select type into v_type from public.suppliers where id = v_bill.supplier_id;
  if v_type = 'shop' then
    if jsonb_typeof(p_payment) = 'object' then
      raise exception 'บิลจากร้านให้บันทึกการจ่ายที่ยอดค้างร้าน' using errcode = '22023';
    end if;
    return;
  end if;
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้านรับซื้อจากบุคคลทั่วไปได้' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payment) is distinct from 'object' or public.ucom_cash_money(p_payment ->> 'amount') <> v_bill.total or v_bill.total = 0 then
    raise exception 'ซื้อจากบุคคลทั่วไปต้องจ่ายเต็มจำนวน % บาท', to_char(v_bill.total, 'FM999,999,990.00') using errcode = 'P0001';
  end if;
  if coalesce(p_payment ->> 'method', '') not in ('cash', 'transfer', 'owner') then
    raise exception 'ต้องเลือกแหล่งเงิน' using errcode = '22023';
  end if;
  insert into public.supplier_entries (client_id, supplier_id, kind, entry_date, amount, method, bill_id, created_by)
  values (gen_random_uuid(), v_bill.supplier_id, 'payment', v_bill.bill_date, v_bill.total, p_payment ->> 'method', v_bill.id, auth.uid());
end;
$$;

create function public.pos_supplier_check_edit(p_old public.purchase_bills, p_supplier uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_person boolean := exists (select 1 from public.suppliers where id = p_old.supplier_id and type = 'person');
begin
  if p_supplier <> p_old.supplier_id then
    if v_person or exists (select 1 from public.suppliers where id = p_supplier and type = 'person') then
      raise exception 'เปลี่ยนผู้ขายของบิลที่ซื้อจากบุคคลทั่วไปไม่ได้ ให้ยกเลิกบิลแล้วบันทึกใหม่' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.supplier_entries where bill_id = p_old.id and voided_at is null) then
      raise exception 'บิลนี้จ่ายเงินหรือคืนของแล้ว จึงเปลี่ยนร้านไม่ได้ ให้ยกเลิกรายการจ่ายหรือคืนก่อน' using errcode = 'P0001';
    end if;
  end if;
  if v_person and p_old.total <> (select total from public.purchase_bills where id = p_old.id) then
    raise exception 'บิลจากบุคคลทั่วไปจ่ายเต็มไปแล้ว จึงแก้ยอดไม่ได้ ให้ยกเลิกบิลแล้วบันทึกใหม่' using errcode = 'P0001';
  end if;
end;
$$;

select public.pos_patch_function('public.rpc_receive_purchase_bill(jsonb)', 'where id = v_id;',
  E'where id = v_id;\n  perform public.pos_supplier_pay_person(v_id, payload -> ''payment'');');
select public.pos_patch_function('public.rpc_update_purchase_bill(jsonb)', 'where id = v_bill.id;',
  E'where id = v_bill.id;\n  perform public.pos_supplier_check_edit(v_bill, v_supplier);');
-- cancelling a shop's bill leaves money already paid as credit; a person has no account, so the payment goes too
select public.pos_patch_function('public.rpc_cancel_purchase_bill(uuid, text)', 'where id = p_id;',
  $new$where id = p_id;
  update public.supplier_entries e
     set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
    from public.suppliers s
   where s.id = e.supplier_id and s.type = 'person' and e.bill_id = p_id and e.voided_at is null;$new$);

-- ── cash book ────────────────────────────────────────────────────────────────
create function public.pos_supplier_cash_paid(p_date date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(amount), 0) from public.supplier_entries
   where kind = 'payment' and method = 'cash' and voided_at is null and entry_date = p_date
$$;

select public.pos_patch_function('public.rpc_cash_execute(uuid, uuid, text, jsonb)',
  $old$if p_action in ('open', 'correct', 'adjust', 'review', 'reminder', 'covered_sale', 'rebind_device')$old$,
  $new$if p_action in ('open', 'correct', 'adjust', 'review', 'reminder', 'covered_sale', 'rebind_device',
                  'supplier_pay', 'supplier_buy', 'supplier_void', 'supplier_cancel')$new$);
select public.pos_patch_function('public.rpc_cash_execute(uuid, uuid, text, jsonb)', $old$when 'reminder' then$old$,
  $new$when 'supplier_pay', 'supplier_buy' then
      if v_fund is null or v_fund not in ('drawer', 'pending') then
        raise exception 'ต้องเลือกกองเงินสด' using errcode = '22023';
      end if;
      if p_action = 'supplier_pay' then
        v_id := public.rpc_supplier_record(p_payload -> 'entry');
      else
        v_id := public.rpc_receive_purchase_bill(p_payload -> 'bill');
      end if;

    when 'supplier_void', 'supplier_cancel' then
      -- the cash goes back to the fund it came from
      v_id := (p_payload ->> 'id')::uuid;
      select z.fund into v_fund
        from public.ucom_cash_sources z join public.supplier_entries e on e.id = z.source_id
       where z.source_table = 'supplier_entries' and z.booked and e.voided_at is null
         and case when p_action = 'supplier_void' then e.id = v_id else e.bill_id = v_id end;
      if p_action = 'supplier_void' then
        perform public.rpc_supplier_void(v_id, p_payload ->> 'reason');
      else
        perform public.rpc_cancel_purchase_bill(v_id, p_payload ->> 'reason');
      end if;

    when 'reminder' then$new$);
select public.pos_patch_function(p.oid::regprocedure, $old$when 'sales' then$old$,
  $new$when 'supplier_entries' then
        select case when x.voided_at is null then -x.amount else 0 end, x.method into v_amount, v_method
          from public.supplier_entries x where x.id = s.source_id;
      when 'sales' then$new$)
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'ucom_cash_finalize_sources';
select public.pos_patch_function(p.oid::regprocedure, $old$('expenses','repair_jobs','consignments')$old$,
  $new$('expenses','repair_jobs','consignments','supplier_entries')$new$)
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'ucom_cash_post';
select public.pos_patch_function('public.rpc_cash_status()',
  $old$when 'expenses' then (select name from public.expenses where id = z.source_id)$old$,
  $new$when 'expenses' then (select name from public.expenses where id = z.source_id)
              when 'supplier_entries' then (select 'จ่าย ' || q.name from public.supplier_entries e join public.suppliers q on q.id = e.supplier_id where e.id = z.source_id)$new$);

-- closing the day: cash paid to suppliers is not in the drawer any more
select public.pos_patch_function('public.rpc_close_day_summary(date)', $old$'cashParts', v_cash_parts,$old$,
  $new$'cashParts', v_cash_parts,
    'cashSupplierPayments', public.pos_supplier_cash_paid(p_date),$new$);
select public.pos_patch_function('public.rpc_close_day_summary(date)', '- v_cash_payouts - v_cash_parts',
  '- v_cash_payouts - v_cash_parts - public.pos_supplier_cash_paid(p_date)');
select public.pos_patch_function('public.rpc_close_day_digest(date)', '- v_payouts - v_parts,',
  '- v_payouts - v_parts - public.pos_supplier_cash_paid(p_date),');
select public.pos_patch_function('public.rpc_close_day_digest(date)', $old$select 'อะไหล่ · ' || r.job_label$old$,
  $new$select 'จ่ายค่าของที่ซื้อเข้า', public.pos_supplier_cash_paid(p_date) where public.pos_supplier_cash_paid(p_date) > 0
        union all
        select 'อะไหล่ · ' || r.job_label$new$);

-- ── owner reminders and backup ───────────────────────────────────────────────
select public.pos_patch_function('public.rpc_owner_attention()', $old$'isClosedToday', exists ($old$,
  $new$'supplierDueCount', (
      select count(*) from public.v_supplier_debts where open_amount > 0 and due_date between v_today and v_today + 3
    ),
    'supplierOverdueCount', (
      select count(*) from public.v_supplier_debts where open_amount > 0 and due_date < v_today
    ),
    'isClosedToday', exists ($new$);
select public.pos_patch_function('public.rpc_export_backup()', $old$'ucom_cash_movements', coalesce($old$,
  $new$'supplier_entries', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.supplier_entries t), '[]'::jsonb),
      'ucom_cash_movements', coalesce($new$);

drop function public.pos_patch_function(regprocedure, text, text);

revoke all on function public.pos_supplier_entries_guard() from public, anon, authenticated;
revoke all on function public.pos_supplier_open_debts() from public, anon;
grant execute on function public.pos_supplier_open_debts() to authenticated;
revoke all on function public.pos_supplier_lock(uuid) from public, anon, authenticated;
revoke all on function public.pos_supplier_check_date(date) from public, anon, authenticated;
revoke all on function public.pos_supplier_pay_person(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pos_supplier_check_edit(public.purchase_bills, uuid) from public, anon, authenticated;
revoke all on function public.pos_supplier_cash_paid(date) from public, anon, authenticated;
revoke all on function public.rpc_supplier_record(jsonb) from public, anon;
revoke all on function public.rpc_supplier_return(jsonb) from public, anon;
revoke all on function public.rpc_supplier_void(uuid, text) from public, anon;
revoke all on function public.rpc_update_supplier(uuid, text, text) from public, anon;
grant execute on function public.rpc_supplier_record(jsonb), public.rpc_supplier_return(jsonb),
  public.rpc_supplier_void(uuid, text), public.rpc_update_supplier(uuid, text, text) to authenticated;
