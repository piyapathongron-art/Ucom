-- Purchase bills, phase 1 (ADR 0037): one bill from one supplier puts phones and accessories
-- into stock, with cost, in one transaction. Payments, balances and returns come in phase 2.
--
-- Staff can receive a bill and see its costs (ADR 0021). Only the owner edits or cancels one.
-- No effect on the cash book, Expenses or reports: cost reaches profit when the item is sold.

create table public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> '' and length(name) <= 200),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create unique index suppliers_name_once on public.suppliers (lower(btrim(name)));

create table public.purchase_bills (
  id            uuid primary key default gen_random_uuid(),
  -- made by the form when it opens, so a repeated save returns the first bill
  client_id     uuid not null unique,
  supplier_id   uuid not null references public.suppliers (id) on delete restrict,
  bill_no       text,
  bill_date     date not null,
  due_date      date,
  discount      numeric(12, 2) not null default 0 check (discount >= 0),
  shipping      numeric(12, 2) not null default 0 check (shipping >= 0),
  -- the amount on the paper bill; unit costs are rounded, this is not
  total         numeric(12, 2) not null check (total >= 0),
  note          text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  cancelled_at  timestamptz,
  cancelled_by  uuid references public.profiles (id),
  cancel_reason text,
  constraint purchase_bills_due_after_bill check (due_date is null or due_date >= bill_date),
  constraint purchase_bills_cancel check (
    (cancelled_at is null and cancelled_by is null and cancel_reason is null)
    or (cancelled_at is not null and coalesce(btrim(cancel_reason), '') <> '')
  )
);
create unique index purchase_bills_no_once_per_supplier
  on public.purchase_bills (supplier_id, lower(bill_no))
  where bill_no is not null and cancelled_at is null;
create index purchase_bills_by_date on public.purchase_bills (bill_date desc, created_at desc);

create table public.purchase_bill_lines (
  id             uuid primary key default gen_random_uuid(),
  bill_id        uuid not null references public.purchase_bills (id) on delete restrict,
  position       int not null,
  kind           text not null check (kind in ('device', 'product')),
  -- null once a cancelled bill has removed its phone; imei and name stay readable
  device_unit_id uuid references public.device_units (id) on delete set null,
  product_id     uuid references public.products (id) on delete restrict,
  name           text not null,
  imei           text,
  qty            int not null check (qty > 0),
  unit_price     numeric(12, 2) not null check (unit_price >= 0),
  -- unit_price after its share of the bill discount and shipping
  unit_cost      numeric(12, 2) not null check (unit_cost >= 0),
  -- the product just before and after this line: undo restores "before", and the line is
  -- locked as soon as the product no longer matches "after"
  qty_before     int,
  cost_before    numeric(12, 2),
  qty_after      int,
  cost_after     numeric(12, 2),
  constraint purchase_bill_lines_kind check (
    (kind = 'device' and qty = 1 and imei is not null and product_id is null)
    or (kind = 'product' and product_id is not null and device_unit_id is null
        and qty_before is not null and cost_before is not null
        and qty_after is not null and cost_after is not null)
  ),
  unique (bill_id, product_id)
);
create unique index purchase_bill_lines_one_per_device
  on public.purchase_bill_lines (device_unit_id) where device_unit_id is not null;
create index purchase_bill_lines_by_product on public.purchase_bill_lines (product_id);

-- Read through the views below, written through the RPCs only.
alter table public.suppliers enable row level security;
alter table public.purchase_bills enable row level security;
alter table public.purchase_bill_lines enable row level security;
revoke all on public.suppliers, public.purchase_bills, public.purchase_bill_lines from anon, authenticated;

-- True once the goods of a line have moved, so the line can no longer be changed or undone.
-- Security definer because the view below calls it with the reader's rights; outsiders learn nothing.
create function public.pos_purchase_line_locked(p_line public.purchase_bill_lines)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.pos_is_member() then true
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

-- Writes every line that is not locked: the stock first, then the line itself.
-- p_lines keeps the form's order; a locked line is sent as {"id": …} and is left alone.
create function public.pos_purchase_apply_lines(p_bill uuid, p_lines jsonb, p_discount numeric, p_shipping numeric)
returns numeric
language plpgsql
set search_path = ''
as $$
declare
  v_line     jsonb;
  v_position int;
  v_old      public.purchase_bill_lines%rowtype;
  v_product  public.products%rowtype;
  v_gross    numeric := 0;
  v_price    numeric;
  v_sell     numeric;
  v_cost     numeric;
  v_qty      int;
  v_avg      numeric;
  v_device   uuid;
  v_name     text;
  v_imei     text;
begin
  -- 1. check every line and add up the bill before touching stock
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if v_line ->> 'id' is not null then
      select * into v_old from public.purchase_bill_lines
       where id = (v_line ->> 'id')::uuid and bill_id = p_bill;
      if not found then
        raise exception 'ไม่พบรายการนี้ในบิล กรุณาเปิดบิลใหม่' using errcode = 'P0001';
      end if;
      if public.pos_purchase_line_locked(v_old) then
        v_gross := v_gross + v_old.qty * v_old.unit_price;
        continue;
      end if;
      if v_old.kind is distinct from v_line ->> 'kind' then
        raise exception 'เปลี่ยนชนิดรายการไม่ได้ ให้ลบแล้วเพิ่มใหม่' using errcode = 'P0001';
      end if;
    end if;

    v_price := public.ucom_cash_money(v_line ->> 'unit_price');
    if v_line ->> 'kind' = 'device' then
      if coalesce(btrim(v_line ->> 'imei'), '') = '' or coalesce(btrim(v_line ->> 'name'), '') = '' then
        raise exception 'ต้องระบุ IMEI และรุ่นเครื่อง' using errcode = 'P0001';
      end if;
      v_gross := v_gross + v_price;
    elsif v_line ->> 'kind' = 'product' then
      if coalesce(v_line ->> 'qty', '') !~ '^[1-9][0-9]{0,5}$' then
        raise exception 'จำนวนต้องเป็นจำนวนเต็มมากกว่า 0' using errcode = 'P0001';
      end if;
      v_gross := v_gross + (v_line ->> 'qty')::int * v_price;
    else
      raise exception 'ชนิดรายการไม่ถูกต้อง' using errcode = '22023', detail = v_line ->> 'kind';
    end if;
  end loop;

  if v_gross <= 0 then
    raise exception 'ยอดรวมของบิลต้องมากกว่า 0' using errcode = 'P0001';
  end if;
  if p_discount > v_gross then
    raise exception 'ส่วนลดมากกว่ายอดของในบิล' using errcode = 'P0001';
  end if;

  -- same lock order for every bill, so two bills with the same products cannot deadlock
  perform 1 from public.products
    where id in (select (l ->> 'product_id')::uuid from jsonb_array_elements(p_lines) l where l ->> 'product_id' is not null)
    order by id for update;

  -- 2. stock in
  for v_line, v_position in select l.value, l.ordinality from jsonb_array_elements(p_lines) with ordinality l loop
    v_old := null;
    if v_line ->> 'id' is not null then
      select * into v_old from public.purchase_bill_lines where id = (v_line ->> 'id')::uuid;
      if public.pos_purchase_line_locked(v_old) then
        update public.purchase_bill_lines set position = v_position where id = v_old.id;
        continue;
      end if;
    end if;

    v_price := public.ucom_cash_money(v_line ->> 'unit_price');
    -- each unit takes its share of discount and shipping by value
    v_cost := round(v_price * (v_gross - p_discount + p_shipping) / v_gross, 2);

    if v_line ->> 'kind' = 'device' then
      v_imei := btrim(v_line ->> 'imei');
      v_name := btrim(v_line ->> 'name');
      v_sell := public.ucom_cash_money(v_line ->> 'sell_price');
      if exists (select 1 from public.device_units d where d.imei = v_imei and d.id is distinct from v_old.device_unit_id) then
        raise exception 'IMEI % มีอยู่ในระบบแล้ว ยังไม่ได้บันทึกบิลนี้', v_imei using errcode = 'P0001';
      end if;
      if v_old.id is null then
        insert into public.device_units (imei, model_name, acquisition, status, list_price, cost)
        values (v_imei, v_name, 'purchased', 'in_stock', v_sell, v_cost)
        returning id into v_device;
        insert into public.purchase_bill_lines (bill_id, position, kind, device_unit_id, name, imei, qty, unit_price, unit_cost)
        values (p_bill, v_position, 'device', v_device, v_name, v_imei, 1, v_price, v_cost);
      else
        update public.device_units
           set imei = v_imei, model_name = v_name, list_price = v_sell, cost = v_cost
         where id = v_old.device_unit_id;
        update public.purchase_bill_lines
           set position = v_position, name = v_name, imei = v_imei, unit_price = v_price, unit_cost = v_cost
         where id = v_old.id;
      end if;
    else
      v_qty := (v_line ->> 'qty')::int;
      if v_line ->> 'product_id' is null then
        -- goods the shop has never sold before
        if coalesce(btrim(v_line ->> 'name'), '') = '' then
          raise exception 'ต้องระบุชื่อสินค้า' using errcode = 'P0001';
        end if;
        insert into public.products (name, sku, price, qty, cost)
        values (btrim(v_line ->> 'name'), nullif(btrim(v_line ->> 'sku'), ''),
                public.ucom_cash_money(v_line ->> 'sell_price'), 0, 0)
        returning * into v_product;
      else
        select * into v_product from public.products where id = (v_line ->> 'product_id')::uuid;
        if not found then
          raise exception 'ไม่พบสินค้าในสต็อก' using errcode = 'P0001';
        end if;
      end if;

      -- moving weighted average; nothing left, or cost never recorded (0), takes the new cost
      v_avg := case when v_product.qty = 0 or v_product.cost = 0 then v_cost
        else round((v_product.qty * v_product.cost + v_qty * v_cost) / (v_product.qty + v_qty), 2) end;
      update public.products set qty = v_product.qty + v_qty, cost = v_avg where id = v_product.id;

      if v_old.id is null then
        insert into public.purchase_bill_lines (
          bill_id, position, kind, product_id, name, qty, unit_price, unit_cost,
          qty_before, cost_before, qty_after, cost_after)
        values (p_bill, v_position, 'product', v_product.id, v_product.name, v_qty, v_price, v_cost,
                v_product.qty, v_product.cost, v_product.qty + v_qty, v_avg);
      else
        update public.purchase_bill_lines
           set position = v_position, product_id = v_product.id, name = v_product.name, qty = v_qty,
               unit_price = v_price, unit_cost = v_cost,
               qty_before = v_product.qty, cost_before = v_product.cost,
               qty_after = v_product.qty + v_qty, cost_after = v_avg
         where id = v_old.id;
      end if;
    end if;
  end loop;

  return v_gross - p_discount + p_shipping;
end;
$$;

-- Finds the supplier by id, or by name and adds it when new.
create function public.pos_purchase_supplier(payload jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id   uuid := nullif(payload ->> 'supplier_id', '')::uuid;
  v_name text := btrim(coalesce(payload ->> 'supplier_name', ''));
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
  insert into public.suppliers (name, created_by) values (v_name, auth.uid())
  on conflict (lower(btrim(name))) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.suppliers where lower(btrim(name)) = lower(v_name);
  end if;
  return v_id;
end;
$$;

create function public.pos_purchase_check_header(payload jsonb, p_bill uuid, p_supplier uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_date date := (payload ->> 'bill_date')::date;
  v_due  date := nullif(payload ->> 'due_date', '')::date;
begin
  if v_date is null or v_date > (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'วันที่ในบิลต้องไม่เกินวันนี้' using errcode = 'P0001';
  end if;
  if v_due < v_date then
    raise exception 'วันครบกำหนดต้องไม่ก่อนวันที่ในบิล' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.purchase_bills b
     where b.supplier_id = p_supplier and b.cancelled_at is null and b.id is distinct from p_bill
       and lower(b.bill_no) = lower(nullif(btrim(payload ->> 'bill_no'), ''))
  ) then
    raise exception 'เลขที่บิลนี้ของร้านนี้มีอยู่แล้ว' using errcode = 'P0001';
  end if;
  if jsonb_typeof(payload -> 'lines') is distinct from 'array' or jsonb_array_length(payload -> 'lines') = 0 then
    raise exception 'ต้องมีของในบิลอย่างน้อย 1 รายการ' using errcode = 'P0001';
  end if;
  if (select count(*) <> count(distinct l ->> 'product_id') from jsonb_array_elements(payload -> 'lines') l
       where l ->> 'product_id' is not null) then
    raise exception 'มีสินค้าเดียวกันสองแถว กรุณารวมเป็นแถวเดียว' using errcode = 'P0001';
  end if;
  if (select count(*) <> count(distinct btrim(l ->> 'imei')) from jsonb_array_elements(payload -> 'lines') l
       where l ->> 'kind' = 'device' and l ->> 'imei' is not null) then
    raise exception 'มี IMEI ซ้ำกันในบิลนี้' using errcode = 'P0001';
  end if;
end;
$$;

create function public.rpc_receive_purchase_bill(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id       uuid;
  v_supplier uuid;
  v_discount numeric;
  v_shipping numeric;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  select id into v_id from public.purchase_bills where client_id = (payload ->> 'client_id')::uuid;
  if found then
    return v_id;
  end if;

  v_supplier := public.pos_purchase_supplier(payload);
  perform public.pos_purchase_check_header(payload, null, v_supplier);
  if exists (select 1 from jsonb_array_elements(payload -> 'lines') l where l ->> 'id' is not null) then
    raise exception 'รายการในบิลใหม่ไม่ถูกต้อง' using errcode = '22023';
  end if;
  v_discount := public.ucom_cash_money(coalesce(nullif(payload ->> 'discount', ''), '0'));
  v_shipping := public.ucom_cash_money(coalesce(nullif(payload ->> 'shipping', ''), '0'));

  -- a second save running at the same moment waits here, then gets the first bill
  insert into public.purchase_bills (client_id, supplier_id, bill_no, bill_date, due_date, discount, shipping, total, note, created_by)
  values ((payload ->> 'client_id')::uuid, v_supplier, nullif(btrim(payload ->> 'bill_no'), ''),
          (payload ->> 'bill_date')::date, nullif(payload ->> 'due_date', '')::date,
          v_discount, v_shipping, 0, nullif(btrim(payload ->> 'note'), ''), auth.uid())
  on conflict (client_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.purchase_bills where client_id = (payload ->> 'client_id')::uuid;
    return v_id;
  end if;

  update public.purchase_bills
     set total = public.pos_purchase_apply_lines(v_id, payload -> 'lines', v_discount, v_shipping)
   where id = v_id;
  return v_id;
end;
$$;

-- Puts the stock of one line back to what it was before the bill.
create function public.pos_purchase_undo_line(p_line public.purchase_bill_lines)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if public.pos_purchase_line_locked(p_line) then
    raise exception '% ขายหรือเปลี่ยนไปแล้ว จึงแก้หรือยกเลิกรายการนี้ไม่ได้', p_line.name using errcode = 'P0001';
  end if;
  if p_line.kind = 'device' then
    delete from public.device_units where id = p_line.device_unit_id;
  else
    update public.products set qty = p_line.qty_before, cost = p_line.cost_before where id = p_line.product_id;
  end if;
end;
$$;

create function public.pos_purchase_lock_bill(p_id uuid)
returns public.purchase_bills
language plpgsql
set search_path = ''
as $$
declare
  v_bill public.purchase_bills%rowtype;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  select * into v_bill from public.purchase_bills where id = p_id for update;
  if not found then
    raise exception 'ไม่พบบิลซื้อเข้า' using errcode = 'P0001';
  end if;
  if v_bill.cancelled_at is not null then
    raise exception 'บิลนี้ถูกยกเลิกแล้ว' using errcode = 'P0001';
  end if;
  -- hold the stock still while the locked/unlocked decision is made
  perform 1 from public.products where id in (select product_id from public.purchase_bill_lines where bill_id = p_id) order by id for update;
  perform 1 from public.device_units where id in (select device_unit_id from public.purchase_bill_lines where bill_id = p_id) order by id for update;
  return v_bill;
end;
$$;

create function public.rpc_update_purchase_bill(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill     public.purchase_bills%rowtype;
  v_old      public.purchase_bill_lines%rowtype;
  v_supplier uuid;
  v_discount numeric := public.ucom_cash_money(coalesce(nullif(payload ->> 'discount', ''), '0'));
  v_shipping numeric := public.ucom_cash_money(coalesce(nullif(payload ->> 'shipping', ''), '0'));
  v_kept     boolean;
begin
  v_bill := public.pos_purchase_lock_bill((payload ->> 'id')::uuid);
  v_supplier := public.pos_purchase_supplier(payload);
  perform public.pos_purchase_check_header(payload, v_bill.id, v_supplier);

  for v_old in select * from public.purchase_bill_lines where bill_id = v_bill.id loop
    v_kept := exists (select 1 from jsonb_array_elements(payload -> 'lines') l where l ->> 'id' = v_old.id::text);
    if public.pos_purchase_line_locked(v_old) then
      if not v_kept then
        raise exception '% ขายหรือเปลี่ยนไปแล้ว จึงลบออกจากบิลไม่ได้', v_old.name using errcode = 'P0001';
      end if;
      -- a locked line keeps its cost, so its share of discount and shipping cannot change
      if v_discount <> v_bill.discount or v_shipping <> v_bill.shipping then
        raise exception 'ของในบิลขายหรือเปลี่ยนไปบางส่วนแล้ว จึงแก้ส่วนลดหรือค่าส่งไม่ได้' using errcode = 'P0001';
      end if;
    elsif not v_kept then
      perform public.pos_purchase_undo_line(v_old);
      delete from public.purchase_bill_lines where id = v_old.id;
    elsif v_old.kind = 'product' then
      -- back to "before", and mark the line as matching so it still counts as unlocked below
      perform public.pos_purchase_undo_line(v_old);
      update public.purchase_bill_lines set qty_after = qty_before, cost_after = cost_before where id = v_old.id;
    end if;
  end loop;

  update public.purchase_bills
     set supplier_id = v_supplier,
         bill_no = nullif(btrim(payload ->> 'bill_no'), ''),
         bill_date = (payload ->> 'bill_date')::date,
         due_date = nullif(payload ->> 'due_date', '')::date,
         note = nullif(btrim(payload ->> 'note'), ''),
         discount = v_discount,
         shipping = v_shipping,
         total = public.pos_purchase_apply_lines(v_bill.id, payload -> 'lines', v_discount, v_shipping)
   where id = v_bill.id;
end;
$$;

create function public.rpc_cancel_purchase_bill(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.purchase_bill_lines%rowtype;
begin
  perform public.pos_purchase_lock_bill(p_id);
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'ต้องระบุเหตุผลที่ยกเลิก' using errcode = 'P0001';
  end if;
  for v_old in select * from public.purchase_bill_lines where bill_id = p_id loop
    perform public.pos_purchase_undo_line(v_old);
  end loop;
  update public.purchase_bills
     set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(p_reason)
   where id = p_id;
end;
$$;

create view public.v_suppliers with (security_invoker = false) as
select s.id, s.name from public.suppliers s where public.pos_is_member();

create view public.v_purchase_bills with (security_invoker = false) as
select
  b.id, b.supplier_id, s.name as supplier_name, b.bill_no, b.bill_date, b.due_date,
  b.discount, b.shipping, b.total, b.note, b.created_at, p.display_name as created_by_name,
  b.cancelled_at, b.cancel_reason,
  l.device_count, l.product_qty,
  concat_ws(' ', b.bill_no, s.name, l.search_text) as search_text
from public.purchase_bills b
join public.suppliers s on s.id = b.supplier_id
left join public.profiles p on p.id = b.created_by
cross join lateral (
  select
    count(*) filter (where x.kind = 'device') as device_count,
    coalesce(sum(x.qty) filter (where x.kind = 'product'), 0) as product_qty,
    string_agg(concat_ws(' ', x.name, x.imei), ' ') as search_text
  from public.purchase_bill_lines x where x.bill_id = b.id
) l
where public.pos_is_member();

create view public.v_purchase_bill_lines with (security_invoker = false) as
select
  l.id, l.bill_id, l.position, l.kind, l.device_unit_id, l.product_id,
  coalesce(d.model_name, p.name, l.name) as name,
  coalesce(d.imei, l.imei) as imei,
  p.sku,
  l.qty, l.unit_price, l.unit_cost,
  coalesce(d.list_price, p.price) as sell_price,
  b.cancelled_at is not null or public.pos_purchase_line_locked(l) as is_locked,
  s.name as supplier_name, b.bill_no, b.bill_date
from public.purchase_bill_lines l
join public.purchase_bills b on b.id = l.bill_id
join public.suppliers s on s.id = b.supplier_id
left join public.device_units d on d.id = l.device_unit_id
left join public.products p on p.id = l.product_id
where public.pos_is_member();

revoke all on public.v_suppliers, public.v_purchase_bills, public.v_purchase_bill_lines from anon, authenticated;
grant select on public.v_suppliers, public.v_purchase_bills, public.v_purchase_bill_lines to authenticated;

revoke all on function public.pos_purchase_line_locked(public.purchase_bill_lines) from public, anon;
grant execute on function public.pos_purchase_line_locked(public.purchase_bill_lines) to authenticated;
revoke all on function public.pos_purchase_apply_lines(uuid, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public.pos_purchase_supplier(jsonb) from public, anon, authenticated;
revoke all on function public.pos_purchase_check_header(jsonb, uuid, uuid) from public, anon, authenticated;
revoke all on function public.pos_purchase_undo_line(public.purchase_bill_lines) from public, anon, authenticated;
revoke all on function public.pos_purchase_lock_bill(uuid) from public, anon, authenticated;
revoke all on function public.rpc_receive_purchase_bill(jsonb) from public, anon;
revoke all on function public.rpc_update_purchase_bill(jsonb) from public, anon;
revoke all on function public.rpc_cancel_purchase_bill(uuid, text) from public, anon;
grant execute on function public.rpc_receive_purchase_bill(jsonb) to authenticated;
grant execute on function public.rpc_update_purchase_bill(jsonb) to authenticated;
grant execute on function public.rpc_cancel_purchase_bill(uuid, text) to authenticated;

-- The backup covers the three new tables; everything else is unchanged from 20261224120000.
create or replace function public.rpc_export_backup()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'exportedAt', clock_timestamp(),
    'version', 2,
    'tables', jsonb_build_object(
      'profiles', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.profiles t), '[]'::jsonb),
      'categories', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.categories t), '[]'::jsonb),
      'topup_carriers', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.topup_carriers t), '[]'::jsonb),
      'products', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.products t), '[]'::jsonb),
      'sf_orders', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.sf_orders t), '[]'::jsonb),
      'device_units', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.device_units t), '[]'::jsonb),
      'sales', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.sales t), '[]'::jsonb),
      'sale_items', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.sale_items t), '[]'::jsonb),
      'repair_jobs', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.repair_jobs t), '[]'::jsonb),
      'topup_wallet_entries', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.topup_wallet_entries t), '[]'::jsonb),
      'topup_wallet_openings', coalesce((select jsonb_agg(to_jsonb(t) order by t.carrier_id) from public.topup_wallet_openings t), '[]'::jsonb),
      'expenses', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.expenses t), '[]'::jsonb),
      'shop_income', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.shop_income t), '[]'::jsonb),
      'day_closings', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.day_closings t), '[]'::jsonb),
      'sf_commission_receipts', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.sf_commission_receipts t), '[]'::jsonb),
      'sf_dealer_entries', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.sf_dealer_entries t), '[]'::jsonb),
      'suppliers', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.suppliers t), '[]'::jsonb),
      'purchase_bills', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.purchase_bills t), '[]'::jsonb),
      'purchase_bill_lines', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.purchase_bill_lines t), '[]'::jsonb),
      'consignments', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.consignments t), '[]'::jsonb),
      'ucom_cash_book', coalesce((select jsonb_agg(to_jsonb(t) - 'device_key_hash' order by t.id) from public.ucom_cash_book t), '[]'::jsonb),
      'ucom_cash_operations', coalesce((
        select jsonb_agg(
          jsonb_set(to_jsonb(t), '{payload}', (t.payload - 'deviceToken'))
          order by t.id
        )
        from public.ucom_cash_operations t
      ), '[]'::jsonb),
      'ucom_cash_movements', coalesce((select jsonb_agg(to_jsonb(t) order by t.sequence) from public.ucom_cash_movements t), '[]'::jsonb),
      'ucom_cash_sources', coalesce((select jsonb_agg(to_jsonb(t) order by t.source_table, t.source_id) from public.ucom_cash_sources t), '[]'::jsonb),
      'ucom_cash_handovers', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ucom_cash_handovers t), '[]'::jsonb),
      'ucom_cash_closings', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ucom_cash_closings t), '[]'::jsonb),
      'ucom_cash_origins', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ucom_cash_origins t), '[]'::jsonb),
      'ucom_cash_allocations', coalesce((select jsonb_agg(to_jsonb(t) order by t.sequence) from public.ucom_cash_allocations t), '[]'::jsonb),
      'ucom_cash_reminder_config', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ucom_cash_reminder_config t), '[]'::jsonb),
      'ucom_cash_reminder_delivery', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ucom_cash_reminder_delivery t), '[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.rpc_export_backup() from public, anon;
grant execute on function public.rpc_export_backup() to authenticated;
