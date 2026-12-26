-- 02-apply-purge-guard.sql: generated from supabase/migrations/20261201090000_cash_guard_e2e_purge.sql
-- File SHA-256 (LF): 5a4ce7a0f09085760a585ce22b3c2b8ace04e8d95881c0d9575c4006c6c3fd2d
-- Paste the WHOLE file into the SQL editor and run it once. Any error rolls everything back.
begin;
set local lock_timeout = '5s';

do $precheck$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261201090000') then
    raise exception 'STOP: 20261201090000 is already applied';
  end if;
  if (select string_agg(md5(regexp_replace(prosrc, '\s+', '', 'g')), ',') from pg_proc where pronamespace = 'public'::regnamespace and proname = 'ucom_cash_guard_source') is distinct from 'f610d9671a068ea041b7040245bbd789' then raise exception 'STOP: ucom_cash_guard_source in production is not the version this migration replaces'; end if;
end
$precheck$;

-- >>> migration file, unchanged
-- Lets e2e teardown remove its own test rows once the cash book is open
-- (docs/pos/plan-e2e-test-data-cleanup-2026-12-01.md). Only the service role, only rows
-- marked ZZTEST, only rows with no sale, no paid part / payout and no ucom_cash_sources row.
-- Every other DELETE keeps the existing refusal. The body is the 20261009090327 version
-- plus the one early branch; same signature, so this replaces it in place.
-- Apply by hand per ADR 0008 (never supabase db push).

create or replace function public.ucom_cash_guard_source()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_op uuid; v_action text; v_epoch uuid; v_new jsonb; v_old jsonb;
  v_keys text[]; v_key text; v_changed boolean := false; v_table text := tg_table_name;
  v_id uuid; v_source public.ucom_cash_sources%rowtype;
begin
  select epoch into v_epoch from public.ucom_cash_book where id for update;
  if v_epoch is null then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;
  -- e2e cleanup only: the service role may delete a ZZTEST row that never touched money
  if tg_op='DELETE' and auth.role()='service_role' then
    v_old:=to_jsonb(old);
    if ((v_table='repair_jobs' and v_old->>'customer_name' like 'ZZTEST%'
          and v_old->>'sale_id' is null and v_old->>'part_cost' is null and v_old->>'part_paid_at' is null)
        or (v_table='consignments' and v_old->>'counterparty_name' like 'ZZTEST%'
          and v_old->>'sale_id' is null and v_old->>'paid_at' is null and v_old->>'payout_method' is null))
       and not exists(select 1 from public.ucom_cash_sources where source_table=v_table and source_id=old.id) then
      return old;
    end if;
  end if;
  if tg_op='DELETE' then raise exception 'ใช้รายการแก้ไขพร้อมเหตุผลแทนการลบประวัติเงิน' using errcode='42501'; end if;
  v_new:=to_jsonb(new); v_old:=to_jsonb(old);
  if tg_op='UPDATE' and v_table in ('sales','shop_income') and exists(select 1 from public.ucom_cash_sources where source_table=v_table and source_id=(v_new->>'id')::uuid and day_frozen) and (case when v_table='sales' then v_new->'sold_at' is distinct from v_old->'sold_at' else v_new->'received_at' is distinct from v_old->'received_at' end) then raise exception 'วันที่รับเงินถูกตรึงแล้ว แก้ไม่ได้' using errcode='42501'; end if;
  v_keys:=case v_table
    when 'sales' then array['payment_method','bill_discount','client_uuid','sold_at']
    when 'sale_items' then array['sale_id','unit_price','qty','item_discount','kind','topup_carrier_id']
    when 'expenses' then array['amount','paid_from']
    when 'shop_income' then array['amount','received_to','received_at']
    when 'repair_jobs' then array['part_cost','part_paid_at','part_paid_from']
    when 'consignments' then array['partner_share','payout_method','paid_at'] end;
  if v_table='repair_jobs' and v_new->>'part_paid_at' is null and v_old->>'part_paid_at' is null then return new; end if;
  if v_table='consignments' and v_new->>'paid_at' is null and v_old->>'paid_at' is null then return new; end if;
  foreach v_key in array v_keys loop
    if v_new->v_key is distinct from v_old->v_key then v_changed:=true; end if;
  end loop;
  if tg_op='UPDATE' and not v_changed then return new; end if;
  v_op:=nullif(current_setting('ucom.cash_operation',true),'')::uuid;
  select action into v_action from public.ucom_cash_operations
    where id=v_op and transaction_id=txid_current() and result is null and actor=auth.uid();
  if not found then raise exception 'ต้องใช้โปรแกรมรุ่นรองรับเงินสองกอง' using errcode='42501'; end if;
  v_id:=(v_new->>'id')::uuid;
  if v_table='sale_items' then
    if tg_op='UPDATE' and new.sale_id is distinct from old.sale_id then
      raise exception 'ย้ายรายการข้ามบิลไม่ได้' using errcode='42501'; end if;
    v_table:='sales'; v_id:=(v_new->>'sale_id')::uuid;
  end if;
  select * into v_source from public.ucom_cash_sources where source_table=v_table and source_id=v_id;
  if found then
    if v_source.booked and v_action<>'correct' then
      raise exception 'รายการจ่ายแล้วต้องแก้ไขโดยเจ้าของร้านพร้อมเหตุผล' using errcode='42501'; end if;
    update public.ucom_cash_sources set last_operation=v_op where source_table=v_table and source_id=v_id;
  else
    if tg_op='UPDATE' and not (v_table='repair_jobs' and v_old->>'part_paid_at' is null)
      and not (v_table='consignments' and v_old->>'paid_at' is null) then
      raise exception 'รายการก่อนเปิดระบบต้องกระทบยอดโดยเจ้าของร้าน' using errcode='P0001'; end if;
    if tg_table_name='sale_items' then
      raise exception 'บิลเก่าเพิ่มรายการเงินไม่ได้' using errcode='P0001'; end if;
    insert into public.ucom_cash_sources(source_table,source_id,original_operation,last_operation,fund)
      values(v_table,v_id,v_op,v_op,'transfer');
  end if;
  return new;
end $$;
revoke all on function public.ucom_cash_guard_source() from public,anon,authenticated;
-- <<< end of migration file

do $postcheck$
begin
  if (select string_agg(md5(regexp_replace(prosrc, '\s+', '', 'g')), ',') from pg_proc where pronamespace = 'public'::regnamespace and proname = 'ucom_cash_guard_source') is distinct from '758ffd500b87d953c5b3390a8bcbbee4' then raise exception 'STOP: ucom_cash_guard_source does not match the migration file'; end if;
end
$postcheck$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201090000', 'cash_guard_e2e_purge');
notify pgrst, 'reload schema';
commit;

-- Expected: one row
select version, name from supabase_migrations.schema_migrations where version = '20261201090000';
