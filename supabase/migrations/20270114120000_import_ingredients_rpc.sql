-- Excel/CSV ingredient import in one transaction: new suppliers, new ingredients and
-- price updates are all written or none are. Security invoker, so RLS and the
-- ingredients triggers (workspace_id, price history, plan limits) apply as before.

create or replace function public.import_ingredients(
  p_workspace_id uuid,
  p_venue_id uuid,
  p_new_suppliers text[],
  p_inserts jsonb,
  p_updates jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_created int;
  v_updated int;
begin
  if not public.is_member(p_workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_inserts) <> 'array' or jsonb_typeof(p_updates) <> 'array' then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  if jsonb_array_length(p_inserts) + jsonb_array_length(p_updates) > 2000
     or coalesce(cardinality(p_new_suppliers), 0) > 2000 then
    raise exception 'TOO_MANY_ROWS' using errcode = '22023';
  end if;

  insert into public.suppliers (workspace_id, name)
  select p_workspace_id, s
  from unnest(coalesce(p_new_suppliers, '{}'::text[])) as s;

  insert into public.ingredients (venue_id, name, unit, price, waste_percent, supplier_id)
  select
    p_venue_id,
    r.name,
    r.unit,
    r.price,
    0,
    (
      select sp.id from public.suppliers sp
      where sp.workspace_id = p_workspace_id
        and r.supplier is not null
        and lower(trim(sp.name)) = lower(trim(r.supplier))
      limit 1
    )
  from jsonb_to_recordset(p_inserts) as r(name text, unit text, price numeric, supplier text);
  get diagnostics v_created = row_count;

  update public.ingredients i
  set price = u.price
  from jsonb_to_recordset(p_updates) as u(id uuid, price numeric)
  where i.id = u.id
    and i.workspace_id = p_workspace_id;
  get diagnostics v_updated = row_count;

  return jsonb_build_object('created', v_created, 'updated', v_updated);
end;
$$;

revoke all on function public.import_ingredients(uuid, uuid, text[], jsonb, jsonb) from public, anon;
grant execute on function public.import_ingredients(uuid, uuid, text[], jsonb, jsonb) to authenticated;
