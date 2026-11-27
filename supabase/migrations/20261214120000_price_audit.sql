alter table public.ingredient_price_history
  add column changed_by uuid references auth.users (id) on delete set null,
  add column changed_by_name text;
create index ingredient_price_history_changed_by_idx
  on public.ingredient_price_history (changed_by) where changed_by is not null;

create function public.attribute_price_history()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  new.changed_by := auth.uid();
  select nullif(btrim(p.full_name), '') into new.changed_by_name
  from public.profiles p where p.id = new.changed_by;
  return new;
end
$$;

revoke all on function public.attribute_price_history() from public, anon, authenticated;
create trigger ingredient_price_history_attribute
  before insert on public.ingredient_price_history
  for each row execute function public.attribute_price_history();

revoke insert, update, delete on public.ingredient_price_history from authenticated;
drop policy ingredient_price_history_insert_chef on public.ingredient_price_history;
drop policy ingredient_price_history_update_chef on public.ingredient_price_history;
drop policy ingredient_price_history_delete_chef on public.ingredient_price_history;
alter policy ingredient_price_history_select_member on public.ingredient_price_history
  using (public.is_member(workspace_id, 'cook') and public.workspace_has_feature(workspace_id, 'priceHistory'));

-- Price updates belong in the audit trail for every workspace.
-- Keep the existing paid-plan policy for recording the initial price.
create or replace function public.log_ingredient_price_change()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  if new.price is null then return new; end if;
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.venues v
      where v.id = new.venue_id
        and public.effective_owner_plan(v.owner_id) in ('starter', 'pro', 'team', 'business')
    ) then
      return new;
    end if;
  elsif new.price is not distinct from old.price then
    return new;
  end if;
  insert into public.ingredient_price_history (workspace_id, ingredient_id, price)
  values (new.workspace_id, new.id, new.price);
  return new;
end
$$;

-- Restock runs the recipe cost refresh in the same transaction.

create or replace function public.refresh_recipe_cost_snapshot(p_recipe_id uuid)
returns table (
  recipe_id uuid,
  workspace_id uuid,
  portion_cost numeric,
  selling_price_net numeric,
  food_cost_pct numeric,
  target_food_cost_pct numeric,
  old_food_cost_pct numeric,
  skipped boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_portions numeric;
  v_selling numeric;
  v_target numeric;
  v_name text;
  v_old_pct numeric;
  v_batch numeric := 0;
  v_line numeric;
  v_has_items boolean := false;
  v_portion numeric;
  v_pct numeric;
  r record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select recipe.workspace_id, recipe.portions, recipe.selling_price_net, recipe.target_food_cost_pct, recipe.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes recipe
  where recipe.id = p_recipe_id
    and (auth.uid() is null or public.is_member(recipe.workspace_id, 'cook'));

  if v_workspace is null then
    return;
  end if;

  select s.food_cost_pct into v_old_pct
  from public.recipe_cost_snapshot s
  where s.recipe_id = p_recipe_id;

  if v_portions is null or v_portions <= 0 then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  for r in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      r.quantity,
      r.unit,
      r.price,
      r.unit,
      coalesce(r.waste_percent, 0)
    );
    if v_line is null then
      -- Unpriced / invalid ingredient → skip entire recipe (do not write zeros).
      recipe_id := p_recipe_id;
      workspace_id := v_workspace;
      portion_cost := null;
      selling_price_net := v_selling;
      food_cost_pct := null;
      target_food_cost_pct := v_target;
      old_food_cost_pct := v_old_pct;
      skipped := true;
      return next;
      return;
    end if;
    v_batch := v_batch + v_line;
  end loop;

  if not v_has_items then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  v_portion := v_batch / v_portions;

  if v_selling is not null and v_selling > 0 then
    v_pct := (v_portion / v_selling) * 100;
  else
    v_pct := null;
  end if;

  insert into public.recipe_cost_snapshot as s (
    recipe_id,
    workspace_id,
    portion_cost,
    selling_price_net,
    food_cost_pct,
    target_food_cost_pct,
    computed_at
  )
  values (
    p_recipe_id,
    v_workspace,
    v_portion,
    v_selling,
    v_pct,
    coalesce(v_target, 30),
    now()
  )
  on conflict on constraint recipe_cost_snapshot_pkey do update
  set
    workspace_id = excluded.workspace_id,
    portion_cost = excluded.portion_cost,
    selling_price_net = excluded.selling_price_net,
    food_cost_pct = excluded.food_cost_pct,
    target_food_cost_pct = excluded.target_food_cost_pct,
    computed_at = excluded.computed_at;

  recipe_id := p_recipe_id;
  workspace_id := v_workspace;
  portion_cost := v_portion;
  selling_price_net := v_selling;
  food_cost_pct := v_pct;
  target_food_cost_pct := coalesce(v_target, 30);
  old_food_cost_pct := v_old_pct;
  skipped := false;
  return next;
end;
$$;

-- The price trigger records changes. An unchanged restock still records one entry.

create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.ingredients;
  v_workspace uuid;
  v_old_price numeric;
  v_recipe_id uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price <= 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id, price into v_workspace, v_old_price
  from public.ingredients
  where id = p_ingredient_id and public.is_member(workspace_id, 'chef')
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_price is not distinct from p_new_price then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (p_ingredient_id, p_new_price, v_row.workspace_id);
  end if;

  -- Refresh every recipe that uses this ingredient (same transaction).
  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;

  return v_row;
end;
$$;

create or replace function public.apply_ingredient_price_internal(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_old_price numeric;
  v_recipe_id uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id, price into v_workspace, v_old_price
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id;

  if v_old_price is not distinct from p_new_price then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (p_ingredient_id, p_new_price, v_workspace);
  end if;

  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;
end;
$$;

-- Keep the existing server action's record ID while recording an actual price change.
create function public.restock_ingredient_with_history_id(p_ingredient_id uuid, p_price numeric)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  history_id uuid;
begin
  perform public.restock_ingredient(p_ingredient_id, p_price);
  select h.id into strict history_id
  from public.ingredient_price_history h
  where h.ingredient_id = p_ingredient_id and h.recorded_at = now() and h.changed_by = auth.uid()
  order by h.id desc
  limit 1;
  return history_id;
end
$$;
revoke all on function public.restock_ingredient_with_history_id(uuid, numeric) from public, anon;
grant execute on function public.restock_ingredient_with_history_id(uuid, numeric) to authenticated;
