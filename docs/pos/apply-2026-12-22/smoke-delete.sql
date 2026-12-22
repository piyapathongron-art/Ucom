-- PERMANENTLY deletes the 2 rows created by the live smoke test on 2026-12-22:
-- 1 abandoned repair job and 1 product. Any wrong count rolls everything back.
begin;
set local lock_timeout = '5s';
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $delete$
declare
  v_count integer;
begin
  delete from public.repair_jobs where id = '0e085b8e-4dfd-4e81-944d-df664eb47b0c' and customer_name = 'ZZTEST-1222 smoke';
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'STOP: repair_jobs deleted %, expected 1', v_count; end if;
  if exists (select 1 from public.sale_items where product_id = 'b804d5dc-58ce-466d-a5d1-7cf275f9be33') then
    raise exception 'STOP: the test product is on a bill';
  end if;
  delete from public.products where id = 'b804d5dc-58ce-466d-a5d1-7cf275f9be33' and sku = 'ZZTEST-1222';
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'STOP: products deleted %, expected 1', v_count; end if;
end
$delete$;
commit;

-- Expected: 0 repairs, 44 products, 1356 sales (when nothing else was added meanwhile)
select (select count(*) from public.repair_jobs) as repairs,
       (select count(*) from public.products) as products,
       (select count(*) from public.sales) as sales;
