-- Production upgrade P0 fixes, security hardening, ADR 0033 (custodian_id & rebind_device),
-- and server-side aggregation / backup RPCs.
--
-- Forward-only, idempotent migration building on ADR 0028-0032 (including 20261017090000).
-- Target schema `public` is shared with DailyGold (ADR 0008): every grant/revoke names
-- only Ucom-owned tables, views, and functions.

-- ─────────────────────────────────────────────────────────────
-- 1. Categories member read policy & rpc_upsert_product preservation
-- ─────────────────────────────────────────────────────────────
drop policy if exists categories_member_read on public.categories;
create policy categories_member_read on public.categories
  for select to authenticated
  using (public.pos_is_member());

drop function if exists public.rpc_upsert_product(jsonb);
create or replace function public.rpc_upsert_product(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id              uuid := nullif(payload ->> 'id', '')::uuid;
  v_category_id     uuid := nullif(payload ->> 'category_id', '')::uuid;
  v_carrier_id      uuid := nullif(payload ->> 'carrier_id', '')::uuid;
  v_current_carrier uuid;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;
  if coalesce(nullif(trim(payload ->> 'name'), ''), '') = '' then
    raise exception 'ต้องระบุชื่อสินค้า' using errcode = 'P0001';
  end if;

  if v_id is not null then
    select p.carrier_id into v_current_carrier
    from public.products p
    where p.id = v_id
    for update;

    if not found then
      raise exception 'ไม่พบสินค้า' using errcode = 'P0001';
    end if;
  end if;

  if payload ? 'carrier_id'
     and v_carrier_id is distinct from v_current_carrier
     and not public.pos_is_owner() then
    raise exception 'เจ้าของร้านเท่านั้นที่กำหนดค่ายซิมได้' using errcode = '42501';
  end if;

  if v_id is not null then
    update public.products
       set name        = payload ->> 'name',
           sku         = nullif(payload ->> 'sku', ''),
           category_id = case when payload ? 'category_id' then v_category_id else category_id end,
           carrier_id  = case when payload ? 'carrier_id' then v_carrier_id else carrier_id end,
           price       = coalesce((payload ->> 'price')::numeric, 0),
           qty         = coalesce((payload ->> 'qty')::int, 0),
           is_active   = coalesce((payload ->> 'is_active')::boolean, true)
     where id = v_id;
    return v_id;
  end if;

  insert into public.products (name, sku, category_id, carrier_id, price, qty, is_active, cost)
  values (
    payload ->> 'name',
    nullif(payload ->> 'sku', ''),
    v_category_id,
    v_carrier_id,
    coalesce((payload ->> 'price')::numeric, 0),
    coalesce((payload ->> 'qty')::int, 0),
    coalesce((payload ->> 'is_active')::boolean, true),
    coalesce((payload ->> 'cost')::numeric, 0)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.rpc_upsert_product(jsonb) from public, anon;
grant execute on function public.rpc_upsert_product(jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 2. v_pos_stock regression fix (restore sale_price fallback)
-- ─────────────────────────────────────────────────────────────
create or replace view public.v_pos_stock with (security_invoker = false) as
select
  'product'::text as kind,
  p.id,
  p.name,
  p.sku           as code,
  c.name          as category_name,
  p.price,
  p.qty,
  case when p.is_active then 'active' else 'inactive' end as status,
  null::text      as acquisition,
  null::uuid      as sf_order_id,
  p.cost,
  p.carrier_id
from public.products p
left join public.categories c on c.id = p.category_id
where public.pos_is_member()

union all

select
  'device'::text,
  d.id,
  d.model_name,
  d.imei,
  null::text,
  coalesce(d.sale_price, d.list_price),
  1,
  d.status,
  d.acquisition,
  d.sf_order_id,
  d.cost,
  null::uuid
from public.device_units d
where public.pos_is_member();

revoke all on public.v_pos_stock from public, anon, authenticated;
grant select on public.v_pos_stock to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 3. v_pos_catalog (+ acquisition column) & rpc_pos_tab_counts()
-- ─────────────────────────────────────────────────────────────
create or replace view public.v_pos_catalog with (security_invoker = false) as
select
  'product'::text as kind,
  p.id,
  p.name,
  p.sku           as code,
  p.price,
  p.qty,
  cat.name        as category_name,
  null::text      as acquisition
from public.products p
left join public.categories cat on cat.id = p.category_id
where p.is_active
  and public.pos_is_member()

union all

select
  'device'::text,
  d.id,
  d.model_name,
  d.imei,
  coalesce(d.sale_price, d.list_price),
  1,
  null::text,
  d.acquisition::text
from public.device_units d
where d.status = 'in_stock'
  and d.acquisition <> 'consigned_in'
  and public.pos_is_member();

revoke all on public.v_pos_catalog from public, anon, authenticated;
grant select on public.v_pos_catalog to authenticated;

drop function if exists public.rpc_pos_tab_counts();
create or replace function public.rpc_pos_tab_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device_count  bigint;
  v_product_count bigint;
  v_topup_count   bigint;
  v_categories    jsonb;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  select count(*) into v_device_count
  from public.device_units d
  where d.status = 'in_stock'
    and d.acquisition <> 'consigned_in';

  select count(*) into v_product_count
  from public.products p
  where p.is_active;

  select count(*) into v_topup_count
  from public.topup_carriers tc
  where tc.is_active;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'sortOrder', c.sort_order,
        'count', c.item_count
      )
      order by c.sort_order, c.name
    ),
    '[]'::jsonb
  )
  into v_categories
  from (
    select
      cat.id,
      cat.name,
      cat.sort_order,
      count(p.id)::bigint as item_count
    from public.categories cat
    left join public.products p
      on p.category_id = cat.id
     and p.is_active
    group by cat.id, cat.name, cat.sort_order
  ) c;

  return jsonb_build_object(
    'all', v_device_count + v_product_count,
    'device', v_device_count,
    'product', v_product_count,
    'topup', v_topup_count,
    'categories', v_categories
  );
end;
$$;

revoke all on function public.rpc_pos_tab_counts() from public, anon;
grant execute on function public.rpc_pos_tab_counts() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 4. rpc_upsert_device status guard
-- ─────────────────────────────────────────────────────────────
drop function if exists public.rpc_upsert_device(jsonb);
create or replace function public.rpc_upsert_device(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id             uuid := nullif(payload ->> 'id', '')::uuid;
  v_target_status  text := nullif(trim(coalesce(payload ->> 'status', '')), '');
  v_current_status text;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  if coalesce(nullif(payload ->> 'imei', ''), '') = ''
     or coalesce(nullif(payload ->> 'model_name', ''), '') = '' then
    raise exception 'ต้องระบุ IMEI และรุ่นเครื่อง' using errcode = 'P0001';
  end if;

  if v_id is not null then
    if v_target_status is not null and v_target_status not in ('in_stock', 'written_off') then
      raise exception 'สถานะเครื่องแก้ไขได้เฉพาะในสต็อกหรือตัดจำหน่าย' using errcode = 'P0001';
    end if;

    select d.status into v_current_status
    from public.device_units d
    where d.id = v_id
    for update;

    if not found then
      raise exception 'ไม่พบเครื่อง' using errcode = 'P0001';
    end if;

    if v_current_status <> 'in_stock' then
      raise exception 'แก้ไขได้เฉพาะเครื่องที่ยังอยู่ในสต็อกเท่านั้น' using errcode = 'P0001';
    end if;

    update public.device_units
       set imei       = payload ->> 'imei',
           model_name = payload ->> 'model_name',
           list_price = coalesce((payload ->> 'list_price')::numeric, list_price),
           sale_price = coalesce((payload ->> 'sale_price')::numeric, sale_price),
           status     = coalesce(v_target_status, status)
     where id = v_id;

    return v_id;
  end if;

  insert into public.device_units (imei, model_name, acquisition, status, list_price, sale_price, cost)
  values (
    payload ->> 'imei',
    payload ->> 'model_name',
    coalesce(nullif(payload ->> 'acquisition', ''), 'purchased'),
    'in_stock',
    (payload ->> 'list_price')::numeric,
    nullif(payload ->> 'sale_price', '')::numeric,
    coalesce((payload ->> 'cost')::numeric, 0)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.rpc_upsert_device(jsonb) from public, anon;
grant execute on function public.rpc_upsert_device(jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 5. 6-table privilege hardening (named tables only — shared schema)
-- ─────────────────────────────────────────────────────────────
revoke all on table public.categories, public.topup_carriers, public.products,
  public.sf_orders, public.device_units, public.topup_wallet_entries
  from public, anon;

revoke truncate, references, trigger on table public.categories, public.topup_carriers,
  public.products, public.sf_orders, public.device_units, public.topup_wallet_entries
  from authenticated;

-- ─────────────────────────────────────────────────────────────
-- 6. Cash Book upgrades (ADR 0033 + performance + token redaction)
-- ─────────────────────────────────────────────────────────────
alter table public.ucom_cash_handovers
  add column if not exists custodian_id uuid references public.profiles(id);

create or replace function public.ucom_cash_can_evidence(p_path text, p_write boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.pos_is_member() and exists(
    select 1
    from public.ucom_cash_handovers h
    where h.id::text = split_part(p_path, '/', 2)
      and (
        h.reporter = auth.uid()
        or h.custodian_id = auth.uid()
        or public.pos_is_owner()
      )
      and case
        when p_write then
          split_part(p_path, '/', 1) = auth.uid()::text
          and h.state in ('handed_over', 'disputed', 'reported')
        else
          h.evidence_path = p_path
      end
  )
$$;

revoke all on function public.ucom_cash_can_evidence(text, boolean) from public, anon;
grant execute on function public.ucom_cash_can_evidence(text, boolean) to authenticated;

create or replace function public.ucom_cash_handover_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', h.id,
    'amount', h.amount::text,
    'custodian', h.custodian,
    'custodianId', h.custodian_id,
    'custodianName', coalesce((select p.display_name from public.profiles p where p.id = h.custodian_id), h.custodian),
    'reporter', h.reporter,
    'reporterId', h.reporter,
    'reporterName', (select p.display_name from public.profiles p where p.id = h.reporter),
    'canSettle', (h.reporter = auth.uid() or h.custodian_id = auth.uid() or public.pos_is_owner()),
    'state', h.state,
    'createdAt', h.created_at,
    'bank', h.bank::text,
    'drawer', h.drawer::text,
    'returned', h.returned::text,
    'depositedAt', h.deposited_at,
    'evidencePath', h.evidence_path,
    'reviewNote', h.review_note,
    'selectedLines', h.selected_lines,
    'drawerBeforeDeparture', h.drawer_before_departure::text,
    'selectedTotal', (h.amount + coalesce(h.drawer_before_departure, 0))::text,
    'bankBound', h.amount::text,
    'snapshot', h.snapshot
  )
  from public.ucom_cash_handovers h
  where h.id = p_id
$$;

revoke all on function public.ucom_cash_handover_json(uuid) from public, anon, authenticated;

create or replace function public.ucom_cash_depart_days(p_operation uuid, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total          numeric := 0;
  v_drawer         numeric;
  v_lines          jsonb := '[]';
  l                jsonb;
  x                record;
  v_available      numeric;
  v_custodian_id   uuid;
  v_custodian_name text;
  v_custodian_text text;
begin
  if nullif(trim(coalesce(p_payload ->> 'custodianId', '')), '') is not null then
    begin
      v_custodian_id := trim(p_payload ->> 'custodianId')::uuid;
    exception when invalid_text_representation then
      raise exception 'รหัสผู้ถือเงินไม่ถูกต้อง' using errcode = '22023';
    end;

    select p.display_name into v_custodian_name
    from public.profiles p
    where p.id = v_custodian_id;

    if not found then
      raise exception 'ไม่พบรายชื่อผู้ถือเงินในระบบ' using errcode = '22023';
    end if;
  end if;

  v_custodian_text := coalesce(nullif(trim(coalesce(p_payload ->> 'custodian', '')), ''), v_custodian_name);

  if jsonb_typeof(p_payload -> 'lines') is distinct from 'array'
    or jsonb_array_length(p_payload -> 'lines') = 0
    or p_payload ->> 'drawerPhysicallySeparated' is distinct from 'true'
    or coalesce(length(v_custodian_text), 0) not between 1 and 120
    or (select count(*) from jsonb_array_elements(p_payload -> 'lines')) <>
       (select count(distinct e.line ->> 'key') from jsonb_array_elements(p_payload -> 'lines') e(line)) then
    raise exception 'เลือกวันที่ ยืนยันเงินแยกเข้าเก๊ะ และผู้ถือเงินให้ครบ' using errcode = '22023';
  end if;

  for l in select * from jsonb_array_elements(p_payload -> 'lines') loop
    select sum(available) into v_available from public.ucom_cash_origin_balances() where key = l ->> 'key';
    if v_available is null or v_available <= 0 or public.ucom_cash_money(l ->> 'amount') <> v_available then
      raise exception 'ยอดรายวันเปลี่ยนแล้ว กรุณาโหลดใหม่' using errcode = '40001';
    end if;
    v_total := v_total + v_available;
  end loop;

  for x in
    select key, receipt_day, kind, sum(available) as amount, min(movement_sequence) as first_sequence
    from public.ucom_cash_origin_balances() i
    where exists (
      select 1 from jsonb_array_elements(p_payload -> 'lines') e(line) where e.line ->> 'key' = i.key
    )
    group by key, receipt_day, kind
    order by receipt_day nulls first, min(movement_sequence), key
  loop
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'key', x.key,
      'receiptDay', x.receipt_day,
      'kind', case when x.receipt_day is null then x.kind else 'date' end,
      'amount', x.amount::text
    ));
  end loop;

  v_drawer := public.ucom_cash_money(p_payload ->> 'drawerBeforeDeparture');
  if v_drawer >= v_total then
    raise exception 'ยอดนำฝากต้องมากกว่า 0' using errcode = '22023';
  end if;

  perform public.ucom_cash_post(p_operation, 'pending', -v_drawer, null, null, null, 'เศษแยกเข้าเก๊ะก่อนนำฝาก');
  perform public.ucom_cash_post(p_operation, 'drawer', v_drawer, null, null, null, 'เศษแยกเข้าเก๊ะก่อนนำฝาก');

  insert into public.ucom_cash_handovers(
    id, reporter, custodian, custodian_id, amount, selected_lines, drawer_before_departure
  ) values (
    p_operation, auth.uid(), v_custodian_text, v_custodian_id, v_total - v_drawer, v_lines, v_drawer
  );

  for x in
    select *
    from public.ucom_cash_origin_balances() i
    where i.available > 0
      and exists (
        select 1 from jsonb_array_elements(p_payload -> 'lines') e(line) where e.line ->> 'key' = i.key
      )
    order by receipt_day nulls first, movement_sequence, id
  loop
    insert into public.ucom_cash_allocations(operation_id, origin_id, available_delta, reserved_delta, handover_id)
    values (p_operation, x.id, -x.available, x.available, p_operation);
  end loop;
end;
$$;

revoke all on function public.ucom_cash_depart_days(uuid, jsonb) from public, anon, authenticated;

-- Read-only status snapshot: no FOR UPDATE write lock.
create or replace function public.rpc_cash_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_book   public.ucom_cash_book%rowtype;
  v_status jsonb;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  select * into v_book from public.ucom_cash_book where id;

  v_status := public.ucom_cash_balances() || jsonb_build_object(
    'epoch', v_book.epoch,
    'dayAllocationsEnabled', v_book.day_allocations_enabled,
    'version', v_book.version,
    'openedAt', v_book.opened_at,
    'receivingDevice', v_book.receiving_device,
    'isReceivingPaused', v_book.receiving_paused,
    'ackVersion', v_book.ack_version,
    'ackAt', v_book.ack_at,
    'asOf', clock_timestamp(),
    'isOwner', public.pos_is_owner(),
    'activationReady', v_book.activation_ready,
    'staffMembers', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', p.id, 'displayName', p.display_name, 'role', p.role)
        order by p.display_name, p.id
      )
      from public.profiles p
      where p.role in ('owner', 'staff')
    ), '[]'::jsonb),
    'reminder', (
      select jsonb_build_object(
        'enabled', enabled,
        'weekday', weekday,
        'time', to_char(remind_at, 'HH24:MI'),
        'minimum', minimum::text,
        'overdueHours', overdue_hours
      )
      from public.ucom_cash_reminder_config
      where id
    ),
    'handovers', coalesce((
      select jsonb_agg(public.ucom_cash_handover_json(h.id) order by h.created_at desc, h.id)
      from (
        select id, created_at
        from public.ucom_cash_handovers
        order by created_at desc, id
        limit 100
      ) h
    ), '[]'::jsonb),
    'closings', coalesce((
      select jsonb_agg(c.snapshot order by c.closing_date desc, c.revision desc)
      from (
        select *
        from public.ucom_cash_closings
        order by closing_date desc, revision desc
        limit 30
      ) c
    ), '[]'::jsonb),
    'sources', case
      when public.pos_is_owner() then coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', z.source_id,
            'table', z.source_table,
            'operationId', z.original_operation,
            'amount', z.amount::text,
            'fund', z.fund,
            'movedAt', z.moved_at,
            'label', case z.source_table
              when 'expenses' then (select name from public.expenses where id = z.source_id)
              when 'shop_income' then (select name from public.shop_income where id = z.source_id)
              when 'repair_jobs' then (select device_desc from public.repair_jobs where id = z.source_id)
              when 'sales' then (select 'บิล ' || bill_no::text from public.sales where id = z.source_id)
              when 'consignments' then (select model_snapshot || ' · ' || counterparty_name from public.consignments where id = z.source_id)
            end
          )
          order by z.moved_at desc, z.source_id
        )
        from (
          select *
          from public.ucom_cash_sources
          where booked
          order by moved_at desc, source_id
          limit 100
        ) z
      ), '[]'::jsonb)
      else '[]'::jsonb
    end,
    'movements', case
      when public.pos_is_owner() then coalesce((
        select jsonb_agg(to_jsonb(m) order by m.sequence desc)
        from (
          select
            sequence::text       as id,
            operation_id         as "operationId",
            source_operation_id  as "sourceOperationId",
            fund,
            amount::text,
            'posting'::text      as kind,
            reason,
            created_at           as "createdAt",
            sequence
          from public.ucom_cash_movements
          order by sequence desc
          limit 50
        ) m
      ), '[]'::jsonb)
      else '[]'::jsonb
    end
  );

  return v_status;
end;
$$;

revoke all on function public.rpc_cash_status() from public, anon;
grant execute on function public.rpc_cash_status() to authenticated;

-- Lightweight read-only cash book metadata for POS polling & receipt pre-checks.
drop function if exists public.rpc_cash_meta();
create or replace function public.rpc_cash_meta()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_book     public.ucom_cash_book%rowtype;
  v_balances jsonb;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  select * into v_book from public.ucom_cash_book where id;
  v_balances := public.ucom_cash_balances();

  return jsonb_build_object(
    'enabled', v_book.epoch is not null,
    'epoch', v_book.epoch,
    'version', v_book.version,
    'isReceivingPaused', v_book.receiving_paused,
    'ackVersion', v_book.ack_version,
    'receivingDevice', v_book.receiving_device,
    'pendingBalance', v_balances ->> 'pending',
    'drawerBalance', v_balances ->> 'drawer',
    'availableBalance', v_balances ->> 'available',
    'reservedBalance', v_balances ->> 'reserved',
    'asOf', clock_timestamp()
  );
end;
$$;

revoke all on function public.rpc_cash_meta() from public, anon;
grant execute on function public.rpc_cash_meta() to authenticated;

-- Building directly on 20261017090000 (preserves ADR 0028 day allocations & ADR 0031 no-pause departure).
create or replace function public.rpc_cash_execute(
  p_operation_id uuid,
  p_epoch uuid,
  p_action text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b                public.ucom_cash_book%rowtype;
  o                public.ucom_cash_operations%rowtype;
  h                public.ucom_cash_handovers%rowtype;
  s                public.ucom_cash_sources%rowtype;
  v_id             uuid;
  v_device_id      uuid;
  v_custodian_id   uuid;
  v_custodian_name text;
  v_custodian_text text;
  v_amount         numeric;
  v_bank           numeric;
  v_drawer         numeric;
  v_return         numeric;
  v_fund           text;
  v_method         text;
  v_stored_payload jsonb;
  v_existing_clean jsonb;
  v_snapshot       jsonb;
  v_result         jsonb;
  v_today          date := (now() at time zone 'Asia/Bangkok')::date;
  v_revision       integer;
  v_item           jsonb;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;
  if p_operation_id is null or p_action is null or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'ข้อมูลคำขอไม่ถูกต้อง' using errcode = '22023';
  end if;
  if p_action in ('open', 'correct', 'adjust', 'review', 'reminder', 'covered_sale', 'rebind_device')
     and not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;

  -- Never persist plaintext deviceToken (or nested receiving_token) into ucom_cash_operations.
  v_stored_payload := p_payload - 'deviceToken';
  if v_stored_payload ? 'payload' and jsonb_typeof(v_stored_payload -> 'payload') = 'object' then
    v_stored_payload := jsonb_set(v_stored_payload, '{payload}', (v_stored_payload -> 'payload') - 'receiving_token');
  end if;

  select * into b from public.ucom_cash_book where id for update;
  select * into o from public.ucom_cash_operations where id = p_operation_id;
  if found then
    v_existing_clean := o.payload - 'deviceToken';
    if v_existing_clean ? 'payload' and jsonb_typeof(v_existing_clean -> 'payload') = 'object' then
      v_existing_clean := jsonb_set(v_existing_clean, '{payload}', (v_existing_clean -> 'payload') - 'receiving_token');
    end if;

    if p_action = 'sale' and o.action = 'covered_sale'
       and v_existing_clean ->> 'originalActor' = auth.uid()::text
       and v_existing_clean -> 'payload' = v_stored_payload -> 'payload' then
      return o.result;
    end if;
    if o.actor <> auth.uid() or o.action <> p_action
       or v_existing_clean <> v_stored_payload
       or o.epoch is distinct from p_epoch then
      raise exception 'เลขคำขอซ้ำแต่ข้อมูลไม่ตรงกัน' using errcode = '22023';
    end if;
    return o.result;
  end if;

  -- Already-recorded pre-cutover replay does not add opening-covered cash.
  if p_action = 'sale' then
    select x.id into v_id
    from public.sales x
    where x.client_uuid = p_payload -> 'payload' ->> 'client_uuid'
      and not exists (
        select 1 from public.ucom_cash_sources z where z.source_table = 'sales' and z.source_id = x.id
      )
      and (x.created_by = auth.uid() or public.pos_is_owner());
    if found then
      return jsonb_build_object('id', v_id, 'openingCovered', true);
    end if;
  end if;

  if p_action = 'open' then
    if not b.day_allocations_enabled then
      raise exception 'ต้องติดตั้งการจัดสรรรายวันก่อนเปิดระบบ' using errcode = '42501';
    end if;
    if not b.activation_ready then
      raise exception 'ยังไม่อนุมัติเปิดระบบหลังตรวจครบทุกช่องทาง' using errcode = '42501';
    end if;
    if b.epoch is not null or p_epoch is not null
       or p_payload ->> 'queueDrained' is distinct from 'true'
       or p_payload ->> 'physicallyPaused' is distinct from 'true'
       or nullif(trim(p_payload ->> 'reason'), '') is null then
      raise exception 'ต้องหยุดรับเงิน ซิงก์ทุกบิล และนับยอดตั้งต้นก่อนเปิดระบบ' using errcode = 'P0001';
    end if;
  elsif b.epoch is null or p_epoch is distinct from b.epoch then
    raise exception 'รอบเปิดระบบไม่ตรงกัน ต้องให้เจ้าของร้านจัดประเภทบิลค้างก่อน' using errcode = 'P0001';
  end if;

  insert into public.ucom_cash_operations(id, epoch, actor, action, payload)
  values (p_operation_id, p_epoch, auth.uid(), p_action, v_stored_payload);

  perform set_config('ucom.cash_operation', p_operation_id::text, true);

  v_fund := p_payload ->> 'fund';
  if p_action in ('expense', 'income', 'part', 'consign_pay', 'correct') then
    if v_fund is null or v_fund not in ('drawer', 'pending', 'transfer') then
      raise exception 'ต้องเลือกแหล่งเงิน' using errcode = '22023';
    end if;
    v_method := case when v_fund = 'transfer' then 'transfer' else 'cash' end;
  end if;

  if p_action = 'handover' then
    raise exception 'กรุณาโหลดโปรแกรมใหม่และเลือกวันนำฝาก' using errcode = '40001';
  end if;

  -- ADR 0031: handover_days relies on exact per-line amounts in ucom_cash_depart_days under the book lock.
  if p_action = 'close' then
    if not b.receiving_paused or b.ack_version is distinct from b.version then
      raise exception 'กรุณาพักรับเงินและซิงก์คิวจากเครื่องหลักก่อน' using errcode = 'P0001';
    end if;
    if (p_payload ->> 'version')::bigint is distinct from b.version then
      raise exception 'ยอดเปลี่ยนแล้ว กรุณาโหลดใหม่และนับอีกครั้ง' using errcode = '40001';
    end if;
  end if;

  if p_action in ('sale', 'repair_close', 'consign_sell', 'consign_settle', 'income') and b.receiving_paused then
    raise exception 'พักรับเงินอยู่ กรุณากลับมารับเงินที่เครื่องหลักก่อน' using errcode = 'P0001';
  end if;

  if p_action in ('sale', 'repair_close', 'consign_sell', 'consign_settle', 'income') and (
    (p_payload ->> 'device')::uuid is distinct from b.receiving_device
    or b.device_key_hash is distinct from sha256(convert_to(p_payload ->> 'deviceToken', 'UTF8'))
  ) then
    raise exception 'ต้องรับเงินจากเครื่องหลักที่กำหนด' using errcode = '42501';
  end if;

  if p_action in ('sale', 'repair_close', 'covered_sale') then
    -- Validate BEFORE legacy numeric(12,2) variables can silently round inputs.
    perform public.ucom_cash_money(coalesce(p_payload -> 'payload' ->> 'bill_discount', '0'));
    for v_item in select * from jsonb_array_elements(p_payload -> 'payload' -> 'items') loop
      perform public.ucom_cash_money(v_item ->> 'unit_price');
      perform public.ucom_cash_money(coalesce(v_item ->> 'item_discount', '0'));
    end loop;
  end if;

  case p_action
    when 'open' then
      if p_payload ->> 'deviceToken' is null or p_payload ->> 'deviceToken' !~ '^[0-9a-f]{64}$' then
        raise exception 'ต้องยืนยันเครื่องรับเงินหลัก' using errcode = '22023';
      end if;
      if (p_payload ->> 'device') is null then
        raise exception 'ต้องระบุเครื่องรับเงินหลัก' using errcode = '22023';
      end if;
      update public.ucom_cash_book
         set epoch = gen_random_uuid(),
             receiving_device = (p_payload ->> 'device')::uuid,
             device_key_hash = sha256(convert_to(p_payload ->> 'deviceToken', 'UTF8')),
             opened_at = clock_timestamp(),
             opened_by = auth.uid()
       where id;
      perform public.ucom_cash_post(p_operation_id, 'drawer', public.ucom_cash_money(p_payload ->> 'drawer'), null, null, null, p_payload ->> 'reason');
      perform public.ucom_cash_post(p_operation_id, 'pending', public.ucom_cash_money(p_payload ->> 'pending'), null, null, null, p_payload ->> 'reason');

    when 'rebind_device' then
      if nullif(trim(coalesce(p_payload ->> 'reason', '')), '') is null
         or p_payload ->> 'confirmNoPendingBills' is distinct from 'true' then
        raise exception 'ต้องระบุเหตุผลและยืนยันว่าไม่มีบิลค้างจากเครื่องเดิม' using errcode = '22023';
      end if;
      if p_payload ->> 'deviceToken' is null or p_payload ->> 'deviceToken' !~ '^[0-9a-f]{64}$' then
        raise exception 'ต้องยืนยันรหัสเครื่องรับเงินหลักใหม่' using errcode = '22023';
      end if;
      begin
        v_device_id := coalesce(
          nullif(trim(coalesce(p_payload ->> 'deviceId', '')), ''),
          nullif(trim(coalesce(p_payload ->> 'device', '')), '')
        )::uuid;
      exception when invalid_text_representation then
        raise exception 'รหัสเครื่องรับเงินหลักไม่ถูกต้อง' using errcode = '22023';
      end;
      if v_device_id is null then
        raise exception 'ต้องระบุเครื่องรับเงินหลักใหม่' using errcode = '22023';
      end if;
      update public.ucom_cash_book
         set receiving_device = v_device_id,
             device_key_hash = sha256(convert_to(p_payload ->> 'deviceToken', 'UTF8')),
             receiving_paused = false,
             ack_version = null,
             ack_at = null
       where id;

    when 'handover_days' then
      perform public.ucom_cash_depart_days(p_operation_id, p_payload);

    when 'handover' then
      v_amount := public.ucom_cash_money(p_payload ->> 'amount');
      if v_amount <= 0 or v_amount > (public.ucom_cash_balances() ->> 'available')::numeric then
        raise exception 'เงินรอฝากที่ใช้ได้ไม่พอ' using errcode = 'P0001';
      end if;
      if nullif(trim(coalesce(p_payload ->> 'custodianId', '')), '') is not null then
        v_custodian_id := trim(p_payload ->> 'custodianId')::uuid;
        select p.display_name into v_custodian_name from public.profiles p where p.id = v_custodian_id;
        if not found then
          raise exception 'ไม่พบรายชื่อผู้ถือเงินในระบบ' using errcode = '22023';
        end if;
      end if;
      v_custodian_text := coalesce(nullif(trim(coalesce(p_payload ->> 'custodian', '')), ''), v_custodian_name);
      insert into public.ucom_cash_handovers(id, reporter, custodian, custodian_id, amount)
      values (p_operation_id, auth.uid(), v_custodian_text, v_custodian_id, v_amount);

    when 'settle' then
      select * into h from public.ucom_cash_handovers where id = (p_payload ->> 'handoverId')::uuid for update;
      if not found
         or h.state <> 'handed_over'
         or (h.reporter <> auth.uid() and h.custodian_id is distinct from auth.uid() and not public.pos_is_owner()) then
        raise exception 'รายการส่งมอบนี้บันทึกฝากซ้ำไม่ได้' using errcode = 'P0001';
      end if;
      v_bank := public.ucom_cash_money(p_payload ->> 'bank');
      v_drawer := public.ucom_cash_money(p_payload ->> 'drawer');
      v_return := public.ucom_cash_money(p_payload ->> 'returned');
      if v_bank <= 0
         or h.amount <> v_bank + v_drawer + v_return
         or p_payload ->> 'physicallyReturned' is distinct from 'true'
         or not coalesce(public.ucom_cash_evidence_valid(h.id, p_payload ->> 'evidencePath'), false)
         or (p_payload ->> 'depositedAt')::timestamptz is null
         or (p_payload ->> 'depositedAt')::timestamptz < h.created_at
         or (p_payload ->> 'depositedAt')::timestamptz > clock_timestamp() + interval '5 minutes' then
        raise exception 'ตรวจยอดคืนเงิน วันฝาก และสลิปให้ครบก่อนบันทึก' using errcode = '22023';
      end if;
      update public.ucom_cash_handovers
         set state = 'reported',
             bank = v_bank,
             drawer = v_drawer,
             returned = v_return,
             deposited_at = (p_payload ->> 'depositedAt')::timestamptz,
             evidence_path = p_payload ->> 'evidencePath'
       where id = h.id;
      perform public.ucom_cash_post(p_operation_id, 'pending', -v_bank, 'handover', h.id, h.id, 'ฝากธนาคาร');
      perform public.ucom_cash_post(p_operation_id, 'pending', -v_drawer, 'handover', h.id, h.id, 'เงินคืนเข้าเก๊ะหลังนำฝาก');
      perform public.ucom_cash_post(p_operation_id, 'drawer', v_drawer, 'handover', h.id, h.id);
      perform public.ucom_cash_release_handover(p_operation_id, h.id);
      v_id := h.id;

    when 'return' then
      update public.ucom_cash_handovers
         set state = 'returned',
             review_note = p_payload ->> 'reason'
       where id = (p_payload ->> 'handoverId')::uuid
         and state = 'handed_over'
         and (reporter = auth.uid() or custodian_id = auth.uid() or public.pos_is_owner())
         and p_payload ->> 'physicallyReturned' = 'true'
         and length(trim(p_payload ->> 'reason')) > 0
      returning id into v_id;
      if not found then
        raise exception 'ต้องคืนเงินทั้งหมดจริงก่อนยกเลิก' using errcode = 'P0001';
      end if;
      perform public.ucom_cash_release_handover(p_operation_id, v_id);

    when 'review' then
      update public.ucom_cash_handovers
         set state = case when (p_payload ->> 'confirmed')::boolean then 'confirmed' else 'disputed' end,
             review_note = p_payload ->> 'reason',
             reviewer = auth.uid(),
             reviewed_at = clock_timestamp()
       where id = (p_payload ->> 'handoverId')::uuid
         and state in ('reported', 'disputed')
         and p_payload ->> 'confirmed' in ('true', 'false')
         and length(trim(p_payload ->> 'reason')) > 0
      returning id into v_id;
      if not found then
        raise exception 'ตรวจสอบรายการฝากนี้ไม่ได้' using errcode = 'P0001';
      end if;

    when 'evidence' then
      update public.ucom_cash_handovers
         set evidence_path = p_payload ->> 'evidencePath',
             state = 'reported',
             review_note = p_payload ->> 'reason'
       where id = (p_payload ->> 'handoverId')::uuid
         and state = 'disputed'
         and (reporter = auth.uid() or custodian_id = auth.uid() or public.pos_is_owner())
         and coalesce(public.ucom_cash_evidence_valid(id, p_payload ->> 'evidencePath'), false)
         and length(trim(p_payload ->> 'reason')) > 0
      returning id into v_id;
      if not found then
        raise exception 'แนบหลักฐานใหม่ไม่ได้' using errcode = 'P0001';
      end if;

    when 'close' then
      v_drawer := public.ucom_cash_money(p_payload ->> 'drawerCount');
      v_return := public.ucom_cash_money(p_payload ->> 'pendingCount');
      perform public.rpc_close_day(v_drawer + v_return, left(coalesce(p_payload ->> 'note', ''), 1000));
      select coalesce(max(revision), 0) + 1 into v_revision from public.ucom_cash_closings where closing_date = v_today;
      v_snapshot := public.ucom_cash_balances() || jsonb_build_object(
        'id', p_operation_id,
        'date', v_today,
        'revision', v_revision,
        'asOf', clock_timestamp(),
        'version', b.version + 1,
        'drawerCount', v_drawer::text,
        'pendingCount', v_return::text,
        'drawerVariance', (v_drawer - (public.ucom_cash_balances() ->> 'drawer')::numeric)::text,
        'pendingVariance', (v_return - (public.ucom_cash_balances() ->> 'available')::numeric)::text,
        'note', left(coalesce(p_payload ->> 'note', ''), 1000),
        'daily', public.rpc_close_day_digest(v_today)
      );
      insert into public.ucom_cash_closings(id, closing_date, revision, snapshot)
      values (p_operation_id, v_today, v_revision, v_snapshot);

    when 'adjust' then
      if nullif(trim(p_payload ->> 'reason'), '') is null
         or p_payload ->> 'kind' is null
         or p_payload ->> 'kind' not in ('reconciliation', 'refund')
         or v_fund is null
         or v_fund not in ('drawer', 'pending')
         or not exists (
           select 1 from public.ucom_cash_operations where id = (p_payload ->> 'sourceOperationId')::uuid and result is not null
         ) then
        raise exception 'ต้องอ้างอิงรายการต้นทางและเหตุผลการปรับเงิน' using errcode = '22023';
      end if;
      v_amount := public.ucom_cash_money(p_payload ->> 'amount', true);
      if v_amount = 0 or (p_payload ->> 'kind' = 'refund' and v_amount >= 0) then
        raise exception 'ยอดคืนเงินไม่ถูกต้อง' using errcode = '22023';
      end if;
      if p_payload ->> 'kind' = 'refund' then
        select coalesce(sum(x.amount), 0) into v_bank
        from public.ucom_cash_sources x
        where x.original_operation = (p_payload ->> 'sourceOperationId')::uuid
          and x.booked
          and x.source_table in ('sales', 'shop_income')
          and x.fund <> 'transfer'
          and x.amount > 0;
        select coalesce(sum(m.amount), 0) into v_return
        from public.ucom_cash_movements m
        join public.ucom_cash_operations x on x.id = m.operation_id
        where x.action = 'adjust'
          and x.payload ->> 'kind' = 'refund'
          and m.source_operation_id = (p_payload ->> 'sourceOperationId')::uuid;
        if v_bank + v_return + v_amount < 0 then
          raise exception 'ยอดคืนเกินเงินสดที่ต้นทางรับไว้' using errcode = '22023';
        end if;
      end if;
      perform public.ucom_cash_post(
        p_operation_id, v_fund, v_amount, null, null,
        (p_payload ->> 'sourceOperationId')::uuid,
        (p_payload ->> 'kind') || ': ' || (p_payload ->> 'reason')
      );

    when 'sale' then
      if p_payload -> 'payload' ->> 'client_uuid' is distinct from p_operation_id::text then
        raise exception 'เลขบิลไม่ตรงกับเลขคำขอ' using errcode = '22023';
      end if;
      if p_payload -> 'payload' ->> 'cash_epoch' is distinct from b.epoch::text then
        raise exception 'บิลค้างก่อนเปิดระบบต้องจัดประเภทโดยเจ้าของร้าน' using errcode = 'P0001';
      end if;
      if (p_payload ->> 'device')::uuid is distinct from b.receiving_device then
        raise exception 'ต้องรับเงินจากเครื่องหลักที่กำหนด' using errcode = 'P0001';
      end if;
      v_id := public.rpc_create_sale(p_payload -> 'payload');

    when 'covered_sale' then
      if nullif(trim(p_payload ->> 'reason'), '') is null
         or p_payload -> 'payload' ->> 'client_uuid' is distinct from p_operation_id::text
         or not exists (
           select 1 from public.profiles where id = (p_payload ->> 'originalActor')::uuid and role in ('owner', 'staff')
         ) then
        raise exception 'ต้องจัดประเภทบิลพร้อมเหตุผลและเลขเดิม' using errcode = '22023';
      end if;
      v_id := public.rpc_create_sale(p_payload -> 'payload');
      update public.sales set created_by = (p_payload ->> 'originalActor')::uuid where id = v_id;

    when 'expense' then
      v_amount := public.ucom_cash_money(p_payload ->> 'amount');
      if v_amount <= 0 or length(trim(p_payload ->> 'name')) not between 1 and 200 then
        raise exception 'ข้อมูลรายจ่ายไม่ถูกต้อง' using errcode = '22023';
      end if;
      if p_payload ->> 'date' is not null and not public.pos_is_owner() then
        raise exception 'เฉพาะเจ้าของร้านเลือกวันที่ได้' using errcode = '42501';
      end if;
      insert into public.expenses(name, amount, spent_at, paid_from, created_by)
      values (trim(p_payload ->> 'name'), v_amount, coalesce((p_payload ->> 'date')::date, v_today), v_method, auth.uid())
      returning id into v_id;

    when 'income' then
      if v_fund = 'drawer' then
        raise exception 'รายรับเงินสดเข้ากองรอฝาก' using errcode = '22023';
      end if;
      v_id := public.rpc_add_shop_income(p_payload ->> 'name', public.ucom_cash_money(p_payload ->> 'amount'), v_method);

    when 'part' then
      if exists (select 1 from public.repair_jobs where id = (p_payload ->> 'id')::uuid and part_paid_at is not null) then
        raise exception 'อะไหล่จ่ายแล้วต้องแก้ไขโดยเจ้าของร้าน' using errcode = 'P0001';
      end if;
      v_amount := public.ucom_cash_money(p_payload ->> 'amount');
      if v_amount <= 0 then
        raise exception 'ยอดจ่ายต้องมากกว่า 0' using errcode = '22023';
      end if;
      perform public.rpc_set_part_cost((p_payload ->> 'id')::uuid, v_amount, v_method);
      v_id := (p_payload ->> 'id')::uuid;

    when 'repair_close' then
      if p_payload -> 'payload' ->> 'client_uuid' is distinct from p_operation_id::text then
        raise exception 'เลขบิลซ่อมไม่ตรงกับเลขคำขอ' using errcode = '22023';
      end if;
      if exists (select 1 from public.sales where client_uuid = p_operation_id::text)
         and not exists (
           select 1 from public.repair_jobs r join public.sales x on x.id = r.sale_id
           where r.id = (p_payload ->> 'id')::uuid and r.status = 'collected' and x.client_uuid = p_operation_id::text
         ) then
        raise exception 'นำบิลอื่นมาปิดงานซ่อมนี้ไม่ได้' using errcode = '22023';
      end if;
      if (p_payload ->> 'device')::uuid is distinct from b.receiving_device then
        raise exception 'ต้องรับเงินที่เครื่องหลัก' using errcode = 'P0001';
      end if;
      v_id := public.rpc_close_repair_job((p_payload ->> 'id')::uuid, p_payload -> 'payload');

    when 'consign_sell' then
      if (p_payload ->> 'device')::uuid is distinct from b.receiving_device then
        raise exception 'ต้องรับเงินที่เครื่องหลัก' using errcode = 'P0001';
      end if;
      v_id := public.rpc_consignment_sell_in(
        (p_payload ->> 'id')::uuid,
        public.ucom_cash_money(p_payload ->> 'amount'),
        public.ucom_cash_money(p_payload ->> 'share'),
        p_payload ->> 'method',
        p_payload ->> 'account'
      );

    when 'consign_settle' then
      if (p_payload ->> 'device')::uuid is distinct from b.receiving_device then
        raise exception 'ต้องรับเงินที่เครื่องหลัก' using errcode = 'P0001';
      end if;
      v_id := public.rpc_consignment_settle_out((p_payload ->> 'id')::uuid, p_payload ->> 'method', p_payload ->> 'account');

    when 'consign_pay' then
      perform public.rpc_consignment_pay_in((p_payload ->> 'id')::uuid, v_method);
      v_id := (p_payload ->> 'id')::uuid;

    when 'correct' then
      if nullif(trim(p_payload ->> 'reason'), '') is null then
        raise exception 'ต้องระบุเหตุผลการแก้ไข' using errcode = '22023';
      end if;
      select * into s from public.ucom_cash_sources where source_table = p_payload ->> 'table' and source_id = (p_payload ->> 'id')::uuid;
      if not found or not s.booked then
        raise exception 'รายการเก่าต้องกระทบยอดอย่างชัดเจน' using errcode = 'P0001';
      end if;
      if exists (select 1 from public.ucom_cash_operations where id = s.original_operation and action = 'covered_sale')
         or exists (
           select 1 from public.ucom_cash_operations
           where action = 'adjust' and payload ->> 'kind' = 'refund' and payload ->> 'sourceOperationId' = s.original_operation::text
         ) then
        raise exception 'ต้นทางนี้มีการจัดยอดตั้งต้นหรือคืนเงินจริงแล้ว ต้องกระทบยอดแยก' using errcode = 'P0001';
      end if;
      v_amount := public.ucom_cash_money(p_payload ->> 'amount');
      v_id := s.source_id;
      case s.source_table
        when 'expenses' then
          update public.expenses set amount = v_amount, paid_from = v_method where id = v_id;
        when 'shop_income' then
          update public.shop_income set amount = v_amount, received_to = v_method where id = v_id;
        when 'repair_jobs' then
          update public.repair_jobs set part_cost = v_amount, part_paid_from = v_method where id = v_id;
        when 'consignments' then
          update public.consignments
             set status = 'selling', partner_share = v_amount, payout_method = v_method
           where id = v_id and direction = 'in' and status = 'paid';
          if not found then
            raise exception 'แก้ได้เฉพาะยอดจ่ายเจ้าของเครื่องฝากเข้า' using errcode = 'P0001';
          end if;
          update public.device_units set cost = v_amount where id = (select device_unit_id from public.consignments where id = v_id);
          update public.sale_items set unit_cost = v_amount where sale_id = (select sale_id from public.consignments where id = v_id);
          update public.consignments set status = 'paid' where id = v_id;
        when 'sales' then
          select coalesce(sum(unit_price * qty - item_discount), 0) into v_bank from public.sale_items where sale_id = v_id;
          if v_amount > v_bank then
            raise exception 'ยอดแก้ไขเกินยอดรายการในบิล ต้องกระทบยอดแยกพร้อมเหตุผล' using errcode = 'P0001';
          end if;
          update public.sales
             set bill_discount = v_bank - v_amount,
                 payment_method = v_method,
                 receiving_account = case when v_method = 'cash' then null else receiving_account end
           where id = v_id;
        else
          raise exception 'ต้นทางไม่รองรับการแก้ไข' using errcode = '22023';
      end case;

    when 'reminder' then
      perform public.ucom_cash_configure_reminder(p_payload);

    else
      raise exception 'ไม่รองรับคำขอนี้' using errcode = '22023';
  end case;

  perform public.ucom_cash_finalize_sources(p_operation_id, v_fund, p_action = 'covered_sale');
  update public.ucom_cash_book set version = version + 1 where id;
  perform public.ucom_cash_assert_allocations();

  if p_action in ('handover_days', 'settle', 'return', 'review', 'evidence') then
    select * into h from public.ucom_cash_handovers where id = coalesce(v_id, p_operation_id);
    v_snapshot := public.ucom_cash_balances() || jsonb_build_object(
      'id', h.id,
      'handover', h.id,
      'handoverId', h.id,
      'event', p_action,
      'eventOperationId', p_operation_id,
      'state', h.state,
      'reporter', h.reporter,
      'reporterName', (select display_name from public.profiles where id = h.reporter),
      'actorId', auth.uid(),
      'custodian', h.custodian,
      'custodianId', h.custodian_id,
      'asOf', clock_timestamp(),
      'version', b.version + 1,
      'selectedLines', h.selected_lines,
      'selectedTotal', (h.amount + coalesce(h.drawer_before_departure, 0))::text,
      'drawerBeforeDeparture', h.drawer_before_departure::text,
      'bankBound', h.amount::text,
      'bank', h.bank::text,
      'drawerAfterReturn', h.drawer::text,
      'returnedPending', h.returned::text,
      'depositedAt', h.deposited_at,
      'reviewNote', h.review_note,
      'evidencePath', h.evidence_path,
      'deposit', case
        when h.bank is null then null
        else jsonb_build_object(
          'bank', h.bank::text,
          'drawer', h.drawer::text,
          'returned', h.returned::text,
          'custodian', h.custodian,
          'depositedAt', h.deposited_at
        )
      end
    );
    update public.ucom_cash_handovers set snapshot = v_snapshot where id = h.id;
  elsif p_action = 'rebind_device' then
    v_snapshot := public.ucom_cash_balances() || jsonb_build_object(
      'id', p_operation_id,
      'event', 'rebind_device',
      'eventOperationId', p_operation_id,
      'actorId', auth.uid(),
      'reporterName', (select display_name from public.profiles where id = auth.uid()),
      'receivingDevice', v_device_id,
      'note', left(trim(p_payload ->> 'reason'), 500),
      'asOf', clock_timestamp(),
      'version', b.version + 1
    );
  end if;

  v_result := jsonb_build_object('id', coalesce(v_id, p_operation_id), 'snapshot', v_snapshot);
  update public.ucom_cash_operations set result = v_result where id = p_operation_id;
  return v_result;
end;
$$;

revoke all on function public.rpc_cash_execute(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.rpc_cash_execute(uuid, uuid, text, jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 7. rpc_create_sale hardening (discount bounds & concurrent client_uuid)
-- ─────────────────────────────────────────────────────────────
drop function if exists public.rpc_create_sale(jsonb);
create or replace function public.rpc_create_sale(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale_id       uuid;
  v_client_uuid   text := nullif(payload ->> 'client_uuid', '');
  v_bill_discount numeric(12, 2) := coalesce((payload ->> 'bill_discount')::numeric, 0);
  v_subtotal      numeric(12, 2) := 0;
  v_item          jsonb;
  v_kind          text;
  v_qty           int;
  v_unit_price    numeric(12, 2);
  v_item_discount numeric(12, 2);
  v_unit_cost     numeric(12, 2);
  v_name          text;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;

  if coalesce(jsonb_array_length(payload -> 'items'), 0) = 0 then
    raise exception 'บิลต้องมีอย่างน้อย 1 รายการ' using errcode = 'P0001';
  end if;

  if v_bill_discount < 0 then
    raise exception 'ส่วนลดท้ายบิลต้องไม่ติดลบ' using errcode = 'P0001';
  end if;

  -- Idempotent insert under concurrency: a duplicate client_uuid returns the existing sale
  -- without double-decrementing stock or throwing a 23505 race error.
  if v_client_uuid is not null then
    insert into public.sales (
      sold_at, payment_method, receiving_account, bill_discount,
      bill_discount_reason, note, created_by, client_uuid
    ) values (
      coalesce((payload ->> 'sold_at')::timestamptz, now()),
      payload ->> 'payment_method',
      nullif(payload ->> 'receiving_account', ''),
      v_bill_discount,
      nullif(payload ->> 'bill_discount_reason', ''),
      nullif(payload ->> 'note', ''),
      (select auth.uid()),
      v_client_uuid
    )
    on conflict (client_uuid) do nothing
    returning id into v_sale_id;

    if v_sale_id is null then
      select s.id into v_sale_id
      from public.sales s
      where s.client_uuid = v_client_uuid;
      return v_sale_id;
    end if;
  else
    insert into public.sales (
      sold_at, payment_method, receiving_account, bill_discount,
      bill_discount_reason, note, created_by, client_uuid
    ) values (
      coalesce((payload ->> 'sold_at')::timestamptz, now()),
      payload ->> 'payment_method',
      nullif(payload ->> 'receiving_account', ''),
      v_bill_discount,
      nullif(payload ->> 'bill_discount_reason', ''),
      nullif(payload ->> 'note', ''),
      (select auth.uid()),
      null
    )
    returning id into v_sale_id;
  end if;

  for v_item in select * from jsonb_array_elements(payload -> 'items') loop
    v_kind          := v_item ->> 'kind';
    v_qty           := case when v_kind in ('device', 'topup') then 1 else coalesce((v_item ->> 'qty')::int, 1) end;
    v_unit_price    := (v_item ->> 'unit_price')::numeric;
    v_item_discount := case when v_kind = 'topup' then 0 else coalesce((v_item ->> 'item_discount')::numeric, 0) end;

    if v_qty <= 0 or v_unit_price is null or v_unit_price < 0 or v_item_discount < 0 then
      raise exception 'ราคาหรือจำนวนสินค้าไม่ถูกต้อง' using errcode = 'P0001';
    end if;

    if v_item_discount > v_unit_price * v_qty then
      raise exception 'ส่วนลดรายการต้องไม่เกินยอดสินค้า' using errcode = 'P0001';
    end if;

    v_subtotal := v_subtotal + (v_unit_price * v_qty - v_item_discount);

    if v_kind = 'product' then
      update public.products p
         set qty = p.qty - v_qty
       where p.id = (v_item ->> 'product_id')::uuid
         and p.qty >= v_qty
      returning p.cost, p.name into v_unit_cost, v_name;

      if not found then
        raise exception 'สินค้าไม่พอขาย หรือไม่พบสินค้า' using errcode = 'P0001';
      end if;

      insert into public.sale_items (
        sale_id, kind, product_id, name_snapshot, unit_cost, unit_price, qty,
        item_discount, item_discount_reason
      ) values (
        v_sale_id, 'product', (v_item ->> 'product_id')::uuid, v_name,
        v_unit_cost, v_unit_price, v_qty,
        v_item_discount,
        nullif(v_item ->> 'item_discount_reason', '')
      );

    elsif v_kind = 'device' then
      update public.device_units d
         set status = 'sold',
             cost = coalesce(d.cost, case when d.acquisition = 'sf_credit' then d.list_price end),
             sf_paid_full_at = case when d.acquisition = 'sf_credit' then coalesce(d.sf_paid_full_at, now()) end
       where d.id = (v_item ->> 'device_unit_id')::uuid
         and d.status = 'in_stock'
      returning coalesce(d.cost, 0), d.model_name into v_unit_cost, v_name;

      if not found then
        raise exception 'เครื่องนี้ขายไม่ได้ — ไม่ได้อยู่ในสต็อกแล้ว' using errcode = 'P0001';
      end if;

      insert into public.sale_items (
        sale_id, kind, device_unit_id, name_snapshot, unit_cost, unit_price, qty,
        item_discount, item_discount_reason
      ) values (
        v_sale_id, 'device', (v_item ->> 'device_unit_id')::uuid, v_name,
        v_unit_cost, v_unit_price, 1,
        v_item_discount,
        nullif(v_item ->> 'item_discount_reason', '')
      );

    elsif v_kind = 'topup' then
      select c.name, round(v_unit_price * (1 - c.commission_rate), 2)
        into v_name, v_unit_cost
      from public.topup_carriers c
      where c.id = (v_item ->> 'topup_carrier_id')::uuid
        and c.is_active;

      if not found then
        raise exception 'ไม่พบค่ายที่เปิดใช้งาน' using errcode = 'P0001';
      end if;

      insert into public.sale_items (
        sale_id, kind, topup_carrier_id, name_snapshot, unit_cost, unit_price, qty
      ) values (
        v_sale_id, 'topup', (v_item ->> 'topup_carrier_id')::uuid, v_name,
        v_unit_cost, v_unit_price, 1
      );

    elsif v_kind = 'service' then
      insert into public.sale_items (
        sale_id, kind, name_snapshot, unit_cost, unit_price, qty,
        item_discount, item_discount_reason
      ) values (
        v_sale_id, 'service',
        coalesce(nullif(v_item ->> 'name', ''), 'บริการ'),
        0, v_unit_price, v_qty,
        v_item_discount,
        nullif(v_item ->> 'item_discount_reason', '')
      );

    else
      raise exception 'ประเภทรายการไม่ถูกต้อง' using errcode = 'P0001';
    end if;
  end loop;

  if v_subtotal - v_bill_discount < 0 then
    raise exception 'ยอดสุทธิบิลต้องไม่ติดลบ' using errcode = 'P0001';
  end if;

  return v_sale_id;
end;
$$;

revoke all on function public.rpc_create_sale(jsonb) from public, anon;
grant execute on function public.rpc_create_sale(jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 8. Server-side aggregation & backup RPCs
-- ─────────────────────────────────────────────────────────────

-- 8a. Report summary (owner-only): channel totals + top 5 items in 1 query.
drop function if exists public.rpc_report_summary(date, date);
create or replace function public.rpc_report_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cash           numeric := 0;
  v_transfer       numeric := 0;
  v_thai_choy_thai numeric := 0;
  v_top_items      jsonb;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง' using errcode = '22023';
  end if;

  with sale_totals as (
    select
      s.payment_method,
      s.receiving_account,
      coalesce(sum(i.unit_price * i.qty - i.item_discount), 0) - s.bill_discount as net_revenue
    from public.sales s
    left join public.sale_items i on i.sale_id = s.id
    where (s.sold_at at time zone 'Asia/Bangkok')::date between p_from and p_to
      and not exists (select 1 from public.repair_jobs r where r.sale_id = s.id)
    group by s.id, s.payment_method, s.receiving_account, s.bill_discount
  )
  select
    coalesce(sum(net_revenue) filter (where receiving_account is distinct from 'ไทยช่วยไทย' and payment_method = 'cash'), 0),
    coalesce(sum(net_revenue) filter (where receiving_account is distinct from 'ไทยช่วยไทย' and payment_method <> 'cash'), 0),
    coalesce(sum(net_revenue) filter (where receiving_account = 'ไทยช่วยไทย'), 0)
  into v_cash, v_transfer, v_thai_choy_thai
  from sale_totals;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('name', t.name, 'qty', t.qty, 'revenue', t.revenue)
      order by t.qty desc, t.name asc
    ),
    '[]'::jsonb
  )
  into v_top_items
  from (
    select
      min(i.name_snapshot) as name,
      sum(i.qty)::bigint as qty,
      coalesce(sum(i.unit_price * i.qty - i.item_discount), 0) as revenue
    from public.sale_items i
    join public.sales s on s.id = i.sale_id
    where i.kind = 'product'
      and (s.sold_at at time zone 'Asia/Bangkok')::date between p_from and p_to
    group by coalesce(i.product_id::text, i.name_snapshot)
    order by sum(i.qty) desc, min(i.name_snapshot) asc
    limit 5
  ) t;

  return jsonb_build_object(
    'channels', jsonb_build_object(
      'cash', v_cash,
      'transfer', v_transfer,
      'thai_choy_thai', v_thai_choy_thai
    ),
    'topItems', v_top_items
  );
end;
$$;

revoke all on function public.rpc_report_summary(date, date) from public, anon;
grant execute on function public.rpc_report_summary(date, date) to authenticated;

-- 8b. Close-day summary (member): exact server-summed totals without 1,000-row cap.
drop function if exists public.rpc_close_day_summary(date);
create or replace function public.rpc_close_day_summary(p_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cash_bills         numeric := 0;
  v_transfer_bills     numeric := 0;
  v_bill_count         bigint  := 0;
  v_cash_expenses      numeric := 0;
  v_transfer_expenses  numeric := 0;
  v_expense_count      bigint  := 0;
  v_cash_income        numeric := 0;
  v_transfer_income    numeric := 0;
  v_income_count       bigint  := 0;
  v_cash_payouts       numeric := 0;
  v_transfer_payouts   numeric := 0;
  v_cash_parts         numeric := 0;
  v_parts_count        bigint  := 0;
  v_sf_count           bigint  := 0;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์ใช้งาน' using errcode = '42501';
  end if;
  if p_date is null then
    raise exception 'ต้องระบุวันที่' using errcode = '22023';
  end if;

  with day_bills as (
    select
      s.payment_method,
      coalesce(sum(i.unit_price * i.qty - i.item_discount), 0) - s.bill_discount as bill_total
    from public.sales s
    left join public.sale_items i on i.sale_id = s.id
    where (s.sold_at at time zone 'Asia/Bangkok')::date = p_date
    group by s.id, s.payment_method, s.bill_discount
  )
  select
    coalesce(sum(bill_total) filter (where payment_method = 'cash'), 0),
    coalesce(sum(bill_total) filter (where payment_method = 'transfer'), 0),
    count(*)
  into v_cash_bills, v_transfer_bills, v_bill_count
  from day_bills;

  select
    coalesce(sum(e.amount) filter (where e.paid_from = 'cash'), 0),
    coalesce(sum(e.amount) filter (where e.paid_from = 'transfer'), 0),
    count(*)
  into v_cash_expenses, v_transfer_expenses, v_expense_count
  from public.expenses e
  where e.spent_at = p_date;

  select
    coalesce(sum(i.amount) filter (where i.received_to = 'cash'), 0),
    coalesce(sum(i.amount) filter (where i.received_to = 'transfer'), 0),
    count(*)
  into v_cash_income, v_transfer_income, v_income_count
  from public.shop_income i
  where i.received_at = p_date;

  select
    coalesce(sum(c.partner_share) filter (where c.payout_method = 'cash'), 0),
    coalesce(sum(c.partner_share) filter (where c.payout_method = 'transfer'), 0)
  into v_cash_payouts, v_transfer_payouts
  from public.consignments c
  where c.direction = 'in'
    and c.status = 'paid'
    and c.paid_at is not null
    and (c.paid_at at time zone 'Asia/Bangkok')::date = p_date;

  select
    coalesce(sum(r.part_cost), 0),
    count(*)
  into v_cash_parts, v_parts_count
  from public.repair_jobs r
  where r.part_paid_from = 'cash'
    and r.part_paid_at is not null
    and (r.part_paid_at at time zone 'Asia/Bangkok')::date = p_date;

  select count(*)
  into v_sf_count
  from public.device_units d
  where d.status = 'financed'
    and d.financed_at is not null
    and (d.financed_at at time zone 'Asia/Bangkok')::date = p_date;

  return jsonb_build_object(
    'date', p_date,
    'cashBills', v_cash_bills,
    'transferBills', v_transfer_bills,
    'billCount', v_bill_count,
    'cashExpenses', v_cash_expenses,
    'transferExpenses', v_transfer_expenses,
    'expenseCount', v_expense_count,
    'cashIncome', v_cash_income,
    'transferIncome', v_transfer_income,
    'incomeCount', v_income_count,
    'cashConsignmentPayouts', v_cash_payouts,
    'transferConsignmentPayouts', v_transfer_payouts,
    'cashParts', v_cash_parts,
    'partsCount', v_parts_count,
    'sfCount', v_sf_count,
    'toSend', v_cash_bills + v_cash_income - v_cash_expenses - v_cash_payouts - v_cash_parts
  );
end;
$$;

revoke all on function public.rpc_close_day_summary(date) from public, anon;
grant execute on function public.rpc_close_day_summary(date) to authenticated;

-- 8c. Ledger totals (owner-only): proper date comparison on shop_income.received_at.
drop function if exists public.rpc_ledger_totals(date, date, text);
create or replace function public.rpc_ledger_totals(
  p_from date,
  p_to date,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern       text;
  v_expense_total numeric := 0;
  v_expense_count bigint  := 0;
  v_income_total  numeric := 0;
  v_income_count  bigint  := 0;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'ช่วงวันที่ไม่ถูกต้อง' using errcode = '22023';
  end if;

  if nullif(trim(coalesce(p_search, '')), '') is not null then
    v_pattern := '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select coalesce(sum(e.amount), 0), count(*)
  into v_expense_total, v_expense_count
  from public.expenses e
  where e.spent_at between p_from and p_to
    and (v_pattern is null or e.name ilike v_pattern escape '\');

  select coalesce(sum(i.amount), 0), count(*)
  into v_income_total, v_income_count
  from public.shop_income i
  where i.received_at between p_from and p_to
    and (v_pattern is null or i.name ilike v_pattern escape '\');

  return jsonb_build_object(
    'expenseTotal', v_expense_total,
    'incomeTotal', v_income_total,
    'expenseCount', v_expense_count,
    'incomeCount', v_income_count
  );
end;
$$;

revoke all on function public.rpc_ledger_totals(date, date, text) from public, anon;
grant execute on function public.rpc_ledger_totals(date, date, text) to authenticated;

-- 8d. Owner attention summary (owner-only): 1 lightweight query for nav/dashboard badges.
drop function if exists public.rpc_owner_attention();
create or replace function public.rpc_owner_attention()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not public.pos_is_owner() then
    raise exception 'เฉพาะเจ้าของร้าน' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'pendingHandoverReviews', (
      select count(*)::bigint from public.ucom_cash_handovers where state = 'reported'
    ),
    'disputedHandovers', (
      select count(*)::bigint from public.ucom_cash_handovers where state = 'disputed'
    ),
    'sfPendingCount', (
      select count(*)::bigint
      from public.device_units d
      where d.status = 'financed'
        and not exists (
          select 1
          from public.sf_commission_receipts r
          where r.device_unit_id = d.id
            and r.voided_at is null
        )
    ),
    'repairsReadyCount', (
      select count(*)::bigint from public.repair_jobs where status = 'ready'
    ),
    'lowStockCount', (
      select count(*)::bigint from public.products where is_active and qty <= 3
    ),
    'consignmentsPendingCount', (
      select count(*)::bigint from public.consignments where status in ('reported_sold', 'sold_unpaid')
    ),
    'isClosedToday', exists (
      select 1 from public.day_closings where closing_date = v_today
    )
  );
end;
$$;

revoke all on function public.rpc_owner_attention() from public, anon;
grant execute on function public.rpc_owner_attention() to authenticated;

-- 8e. Complete ordered JSONB backup snapshot across all Ucom business + ucom_cash_* tables.
drop function if exists public.rpc_export_backup();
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

-- ---------------------------------------------------------------------------
-- 16. rpc_update_repair_details (ADR 0010/0026 safe: non-cost fields only)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_update_repair_details(
  p_job_id uuid,
  p_quoted_price numeric default null,
  p_symptom text default null,
  p_customer_phone text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.pos_is_member() then
    raise exception 'ไม่มีสิทธิ์เข้าถึงระบบ' using errcode = 'P0001';
  end if;

  if p_quoted_price is not null and p_quoted_price < 0 then
    raise exception 'ราคาประเมินต้องไม่ติดลบ' using errcode = 'P0001';
  end if;

  select status into v_status
  from public.repair_jobs
  where id = p_job_id
  for update;

  if v_status is null then
    raise exception 'ไม่พบงานซ่อมนี้' using errcode = 'P0001';
  end if;

  if v_status not in ('pending', 'in_progress', 'ready') then
    raise exception 'แก้ไขได้เฉพาะงานซ่อมที่ยังไม่ปิดงาน' using errcode = 'P0001';
  end if;

  update public.repair_jobs
  set
    quoted_price = p_quoted_price,
    symptom = nullif(btrim(coalesce(p_symptom, '')), ''),
    customer_phone = nullif(btrim(coalesce(p_customer_phone, '')), '')
  where id = p_job_id;
end;
$$;

revoke all on function public.rpc_update_repair_details(uuid, numeric, text, text) from public, anon;
grant execute on function public.rpc_update_repair_details(uuid, numeric, text, text) to authenticated;
