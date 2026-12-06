-- Keep drafts, their lines and the selected requests in one transaction.
-- Invoker functions retain the existing tenant, chef and paid-feature RLS.
begin;

alter table public.purchase_order_items
  alter column qty_ordered type numeric(14, 4),
  alter column qty_received type numeric(14, 4);

create or replace function public.create_purchase_order_drafts(
  p_workspace_id uuid,
  p_lines jsonb,
  p_request_ids uuid[] default '{}',
  p_source_alerts boolean default true,
  p_source_trebovanje boolean default false
)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_group record;
  v_order uuid;
  v_number integer;
  v_count integer;
  v_order_ids uuid[] := '{}';
  v_orders_by_supplier jsonb := '{}';
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_source_alerts is null or p_source_trebovanje is null
     or not (p_source_alerts or p_source_trebovanje) then
    raise exception 'INVALID_SOURCE' using errcode = '22023';
  end if;
  if not public.workspace_has_feature(p_workspace_id, 'stockAlerts')
     or (p_source_trebovanje and not public.workspace_has_feature(p_workspace_id, 'purchaseOrders')) then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) not between 1 and 5000 then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_lines) line
    where jsonb_typeof(line) <> 'object'
      or jsonb_typeof(line->'ingredient_id') is distinct from 'string'
      or jsonb_typeof(line->'qty_ordered') is distinct from 'number'
  ) then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_to_recordset(p_lines) as line(ingredient_id uuid, qty_ordered numeric)
    where line.ingredient_id is null or line.qty_ordered is null
      or line.qty_ordered <= 0 or line.qty_ordered > 9999999999.9999
      or round(line.qty_ordered, 4) <> line.qty_ordered
  ) or (
    select count(distinct line.ingredient_id)
    from jsonb_to_recordset(p_lines) as line(ingredient_id uuid)
  ) <> jsonb_array_length(p_lines) then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if p_request_ids is null or cardinality(p_request_ids) > 200
     or cardinality(p_request_ids) <> (select count(distinct id) from unnest(p_request_ids) id)
     or (cardinality(p_request_ids) > 0 and not p_source_trebovanje) then
    raise exception 'INVALID_REQUESTS' using errcode = '22023';
  end if;

  -- Competing cooks/chefs can decide a request only once. Lock in UUID order.
  perform r.id from public.stock_requests r
  where r.workspace_id = p_workspace_id and r.id = any(p_request_ids)
  order by r.id for update;
  get diagnostics v_count = row_count;
  if v_count <> cardinality(p_request_ids) or exists (
    select from public.stock_requests r
    where r.id = any(p_request_ids) and r.status <> 'na_cekanju'
  ) then
    raise exception 'REQUEST_NOT_PENDING' using errcode = 'P0001';
  end if;
  if exists (
    select from public.stock_requests r
    where r.id = any(p_request_ids) and not exists (
      select from jsonb_to_recordset(p_lines) as line(ingredient_id uuid)
      where line.ingredient_id = r.ingredient_id
    )
  ) then
    raise exception 'REQUEST_NOT_MATCHED' using errcode = 'P0001';
  end if;

  -- Keep supplier/name/unit stable while deriving snapshots and linking requests.
  perform i.id from public.ingredients i
  join jsonb_to_recordset(p_lines) as line(ingredient_id uuid) on line.ingredient_id = i.id
  where i.workspace_id = p_workspace_id
  order by i.id for share of i;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_lines) then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  for v_group in
    select distinct i.supplier_id from public.ingredients i
    join jsonb_to_recordset(p_lines) as line(ingredient_id uuid) on line.ingredient_id = i.id
    where i.workspace_id = p_workspace_id
    order by i.supplier_id nulls first
  loop
    v_number := public.allocate_purchase_order_number(p_workspace_id);
    insert into public.purchase_orders (workspace_id, supplier_id, number, status, created_by)
    values (p_workspace_id, v_group.supplier_id, v_number, 'nacrt', auth.uid())
    returning id into v_order;

    insert into public.purchase_order_items (
      purchase_order_id, ingredient_id, ingredient_name_snapshot, unit, qty_ordered
    )
    select v_order, i.id, i.name, i.unit, line.qty_ordered
    from jsonb_to_recordset(p_lines) as line(ingredient_id uuid, qty_ordered numeric)
    join public.ingredients i on i.id = line.ingredient_id
    where i.workspace_id = p_workspace_id and i.supplier_id is not distinct from v_group.supplier_id;

    v_order_ids := array_append(v_order_ids, v_order);
    v_orders_by_supplier := v_orders_by_supplier || jsonb_build_object(
      coalesce(v_group.supplier_id::text, 'none'), v_order
    );
  end loop;

  update public.stock_requests r
  set status = 'naruceno',
      purchase_order_id = (v_orders_by_supplier->>coalesce(i.supplier_id::text, 'none'))::uuid,
      decided_by = auth.uid(), decided_at = now()
  from public.ingredients i
  where r.id = any(p_request_ids) and r.workspace_id = p_workspace_id
    and r.status = 'na_cekanju' and i.id = r.ingredient_id and i.workspace_id = p_workspace_id;
  get diagnostics v_count = row_count;
  if v_count <> cardinality(p_request_ids) then
    raise exception 'REQUEST_NOT_PENDING' using errcode = 'P0001';
  end if;
  return v_order_ids;
end;
$fn$;

revoke all on function public.create_purchase_order_drafts(uuid, jsonb, uuid[], boolean, boolean) from public, anon;
grant execute on function public.create_purchase_order_drafts(uuid, jsonb, uuid[], boolean, boolean) to authenticated;

create or replace function public.replace_purchase_order_draft_items(p_order_id uuid, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_order public.purchase_orders;
begin
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select * into v_order from public.purchase_orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.is_member(v_order.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not public.workspace_has_feature(v_order.workspace_id, 'stockAlerts') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  if v_order.status <> 'nacrt' then
    raise exception 'ORDER_NOT_DRAFT' using errcode = 'P0001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_items) item
    where jsonb_typeof(item) <> 'object'
      or jsonb_typeof(item->'ingredient_name_snapshot') is distinct from 'string'
      or jsonb_typeof(item->'unit') is distinct from 'string'
      or jsonb_typeof(item->'qty_ordered') is distinct from 'number'
  ) or exists (
    select from jsonb_to_recordset(p_items) as item(
      ingredient_id uuid, ingredient_name_snapshot text, unit text, qty_ordered numeric
    ) where length(btrim(item.ingredient_name_snapshot)) not between 1 and 200
      or length(btrim(item.unit)) not between 1 and 20
      or item.qty_ordered is null or item.qty_ordered <= 0 or item.qty_ordered > 9999999999.9999
      or round(item.qty_ordered, 4) <> item.qty_ordered
      or (item.ingredient_id is not null and not exists (
        select from public.ingredients i
        where i.id = item.ingredient_id and i.workspace_id = v_order.workspace_id
      ))
  ) then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;

  -- Both statements roll back if validation, a trigger or an insert fails.
  delete from public.purchase_order_items where purchase_order_id = p_order_id;
  insert into public.purchase_order_items (
    purchase_order_id, ingredient_id, ingredient_name_snapshot, unit, qty_ordered
  )
  select p_order_id, item.ingredient_id, btrim(item.ingredient_name_snapshot), btrim(item.unit), item.qty_ordered
  from jsonb_to_recordset(p_items) as item(
    ingredient_id uuid, ingredient_name_snapshot text, unit text, qty_ordered numeric
  );
  return p_order_id;
end;
$fn$;

revoke all on function public.replace_purchase_order_draft_items(uuid, jsonb) from public, anon;
grant execute on function public.replace_purchase_order_draft_items(uuid, jsonb) to authenticated;

commit;
