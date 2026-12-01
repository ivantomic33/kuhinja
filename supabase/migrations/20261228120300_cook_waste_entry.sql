-- Redesign PR 4: cook_add_waste_entry (price-free cook waste path after cook price isolation).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Cook waste entry after price isolation (fix for 20261228120000).
-- §5.2 keeps the cook's minimum role for waste INSERT, but add_waste_entry
-- is SECURITY INVOKER and reads ingredients / recipes / recipe_cost_snapshot,
-- which are chef-only since PR 2, and it returns the full row with cost.
-- cook_add_waste_entry is the cook path: SECURITY DEFINER, search_path '',
-- is_member(..., 'cook') + waste_log feature check, cost computed server-side
-- (never accepted from the caller), returns no money columns, no stock
-- adjustment (adjust_stock stays chef-only).
-- =====================================================================
create or replace function public.cook_add_waste_entry(
  p_ingredient_id uuid default null,
  p_recipe_id uuid default null,
  p_quantity numeric default null,
  p_unit text default null,
  p_reason text default null,
  p_note text default null,
  p_client_id uuid default null
)
returns table (
  id uuid,
  workspace_id uuid,
  ingredient_id uuid,
  recipe_id uuid,
  name text,
  quantity numeric,
  unit text,
  reason text,
  client_id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_name text;
  v_unit text;
  v_cost numeric;
  v_row public.waste_entries;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if (p_ingredient_id is not null) = (p_recipe_id is not null) then
    raise exception 'SUBJECT_XOR_REQUIRED' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity <= 0 or abs(p_quantity) > 1000000
     or round(p_quantity, 3) <> p_quantity then
    raise exception 'INVALID_QUANTITY' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in ('istek', 'pokvareno', 'ostatak', 'greška', 'ostalo') then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;
  if p_unit is not null and p_unit not in ('g', 'kg', 'ml', 'l', 'kom', 'pak') then
    raise exception 'INVALID_UNIT' using errcode = '22023';
  end if;

  if p_ingredient_id is not null then
    select i.workspace_id, i.name, i.unit::text, coalesce(i.price, 0)
      into v_workspace, v_name, v_unit, v_cost
    from public.ingredients i
    where i.id = p_ingredient_id;
  else
    select r.workspace_id, r.name into v_workspace, v_name
    from public.recipes r
    where r.id = p_recipe_id;
    v_unit := 'kom';
  end if;

  -- Same error for "missing" and "not yours": no existence oracle.
  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not public.workspace_has_feature(v_workspace, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if p_recipe_id is not null then
    select s.portion_cost into v_cost
    from public.recipe_cost_snapshot s
    where s.recipe_id = p_recipe_id;
    if v_cost is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;
  end if;

  -- Offline retry: only the caller's own entry is returned.
  if p_client_id is not null then
    select * into v_row from public.waste_entries w
    where w.client_id = p_client_id and w.created_by = v_uid;
    if found then
      return query select v_row.id, v_row.workspace_id, v_row.ingredient_id, v_row.recipe_id,
        v_row.ingredient_name_snapshot, v_row.quantity, v_row.unit, v_row.reason,
        v_row.client_id, v_row.created_at;
      return;
    end if;
  end if;

  insert into public.waste_entries (
    workspace_id, ingredient_id, recipe_id, ingredient_name_snapshot, quantity, unit,
    reason, unit_cost_snapshot, is_correction, note, created_by, client_id
  ) values (
    v_workspace, p_ingredient_id, p_recipe_id, v_name, p_quantity, coalesce(p_unit, v_unit),
    p_reason, v_cost, false, nullif(btrim(coalesce(p_note, '')), ''), v_uid, p_client_id
  )
  returning * into v_row;

  return query select v_row.id, v_row.workspace_id, v_row.ingredient_id, v_row.recipe_id,
    v_row.ingredient_name_snapshot, v_row.quantity, v_row.unit, v_row.reason,
    v_row.client_id, v_row.created_at;
end;
$fn$;

revoke all on function public.cook_add_waste_entry(uuid, uuid, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.cook_add_waste_entry(uuid, uuid, numeric, text, text, text, uuid) to authenticated;

$migration_sql$;
end
$apply_migration$;
