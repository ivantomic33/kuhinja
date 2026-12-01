-- Redesign PR 2: price isolation for cooks (chef-only SELECT on money tables, cook RPCs, definer audit).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Redesign PR 2 — price isolation for cooks (decision 3, prompt §6.3).
-- Permissions only, no data changes. Re-runnable.
--
-- 1. SELECT on money-bearing tables is raised from cook to chef.
--    Cook keeps SELECT on stock_levels, suppliers, venues (no money).
-- 2. Cook RPCs (definer, search_path '', is_member(…, 'cook')) return
--    recipes / ingredients / shortages WITHOUT any price or cost column.
-- 3. Audit: definer functions that accepted cook and read or return
--    cost data are raised to chef (apply_pos_import, undo_pos_import,
--    normativ_sales, refresh_recipe_cost_snapshot).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SELECT policies → chef (+ existing feature conditions unchanged)
-- ---------------------------------------------------------------------
drop policy if exists recipes_select_member on public.recipes;
drop policy if exists recipes_select_chef on public.recipes;
create policy recipes_select_chef on public.recipes
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists recipe_items_select_member on public.recipe_items;
drop policy if exists recipe_items_select_chef on public.recipe_items;
create policy recipe_items_select_chef on public.recipe_items
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists ingredients_select_member on public.ingredients;
drop policy if exists ingredients_select_chef on public.ingredients;
create policy ingredients_select_chef on public.ingredients
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists ingredient_price_history_select_member on public.ingredient_price_history;
drop policy if exists ingredient_price_history_select_chef on public.ingredient_price_history;
create policy ingredient_price_history_select_chef on public.ingredient_price_history
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and public.workspace_has_feature(workspace_id, 'priceHistory')
  );

drop policy if exists recipe_cost_snapshot_select_member on public.recipe_cost_snapshot;
drop policy if exists recipe_cost_snapshot_select_chef on public.recipe_cost_snapshot;
create policy recipe_cost_snapshot_select_chef on public.recipe_cost_snapshot
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists recipe_sales_select_member on public.recipe_sales;
drop policy if exists recipe_sales_select_chef on public.recipe_sales;
create policy recipe_sales_select_chef on public.recipe_sales
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and (
      public.workspace_has_feature(workspace_id, 'pos_import')
      or public.workspace_has_feature(workspace_id, 'accounting_norms')
    )
  );

drop policy if exists stock_moves_select_member on public.stock_moves;
drop policy if exists stock_moves_select_chef on public.stock_moves;
create policy stock_moves_select_chef on public.stock_moves
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists stock_movements_select_cook on public.stock_movements;
drop policy if exists stock_movements_select_chef on public.stock_movements;
create policy stock_movements_select_chef on public.stock_movements
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists alerts_select_member on public.alerts;
drop policy if exists alerts_select_chef on public.alerts;
create policy alerts_select_chef on public.alerts
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- waste_entries stores unit_cost_snapshot / cost_rsd.
drop policy if exists waste_entries_select_member on public.waste_entries;
drop policy if exists waste_entries_select_chef on public.waste_entries;
create policy waste_entries_select_chef on public.waste_entries
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and public.workspace_has_feature(workspace_id, 'waste_log')
  );

-- ---------------------------------------------------------------------
-- 2. Cook RPCs — no money columns, ever.
-- ---------------------------------------------------------------------

-- Allergen codes of one recipe (respects the 'allergens' plan feature, as
-- the ingredient_allergens SELECT policy does). Internal helper.
create or replace function public.cook_recipe_allergen_codes(p_workspace_id uuid, p_recipe_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when public.workspace_has_feature(p_workspace_id, 'allergens') then
      coalesce((
        select array_agg(distinct ia.allergen_code order by ia.allergen_code)
        from public.recipe_items ri
        join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
        where ri.recipe_id = p_recipe_id
      ), '{}'::text[])
    else '{}'::text[]
  end
$fn$;

create or replace function public.cook_recipes(p_workspace_id uuid)
returns table (
  id uuid,
  name text,
  portions numeric,
  ingredient_count integer,
  allergens text[],
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
begin
  if auth.uid() is null or p_workspace_id is null
     or not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.name,
    r.portions::numeric,
    (select count(*)::integer from public.recipe_items ri where ri.recipe_id = r.id),
    public.cook_recipe_allergen_codes(r.workspace_id, r.id),
    r.updated_at
  from public.recipes r
  where r.workspace_id = p_workspace_id
  order by lower(r.name), r.id;
end;
$fn$;

create or replace function public.cook_recipe_detail(p_recipe_id uuid)
returns table (
  id uuid,
  name text,
  description text,
  portions numeric,
  updated_at timestamptz,
  allergens text[],
  items jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_workspace uuid;
begin
  if auth.uid() is null or p_recipe_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select r.workspace_id into v_workspace
  from public.recipes r
  where r.id = p_recipe_id;

  -- Same error for "missing" and "not yours": no existence oracle.
  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.name,
    r.description,
    r.portions::numeric,
    r.updated_at,
    public.cook_recipe_allergen_codes(r.workspace_id, r.id),
    coalesce((
      select jsonb_agg(
        jsonb_build_object('name', i.name, 'qty', ri.quantity, 'unit', i.unit)
        order by ri.created_at, i.name
      )
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = r.id
    ), '[]'::jsonb)
  from public.recipes r
  where r.id = p_recipe_id;
end;
$fn$;

create or replace function public.cook_ingredient_options(p_workspace_id uuid)
returns table (id uuid, name text, unit text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
begin
  if auth.uid() is null or p_workspace_id is null
     or not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select i.id, i.name, i.unit
  from public.ingredients i
  where i.workspace_id = p_workspace_id
  order by lower(i.name), i.id;
end;
$fn$;

-- "Fali za danas": items out of stock (nestalo) or below minimum (nisko).
-- PR 4 replaces this to add pending stock_requests rows (status 'zahtev').
create or replace function public.cook_shortages(p_venue_id uuid)
returns table (
  ingredient_id uuid,
  name text,
  unit text,
  qty numeric,
  min_qty numeric,
  status text
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_workspace uuid;
begin
  if auth.uid() is null or p_venue_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    s.ingredient_id,
    i.name,
    i.unit,
    s.qty::numeric,
    s.min_qty::numeric,
    case when s.qty <= 0 then 'nestalo' else 'nisko' end
  from public.stock_levels s
  join public.ingredients i on i.id = s.ingredient_id
  where s.venue_id = p_venue_id
    and (s.qty <= 0 or (s.min_qty > 0 and s.qty < s.min_qty))
  order by (s.qty <= 0) desc, lower(i.name);
end;
$fn$;

revoke all on function public.cook_recipe_allergen_codes(uuid, uuid) from public, anon, authenticated;
do $cook_grants$
declare
  f text;
begin
  foreach f in array array[
    'public.cook_recipes(uuid)',
    'public.cook_recipe_detail(uuid)',
    'public.cook_ingredient_options(uuid)',
    'public.cook_shortages(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$cook_grants$;

-- ---------------------------------------------------------------------
-- 3. Audit of existing definer functions that accepted cook (§6.3 step 4)
--    Bodies are unchanged except the role check (cook → chef).
-- ---------------------------------------------------------------------
-- apply_pos_import: was is_member(..., 'cook') in 20261221120000_pos_import.sql; returns cost/price data -> chef.
create or replace function public.apply_pos_import(
  p_venue_id uuid,
  p_sale_date date,
  p_file_name text,
  p_file_sha256 text,
  p_lines jsonb,
  p_remember jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_sale_id uuid := gen_random_uuid();
  v_import_id uuid := gen_random_uuid();
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_line jsonb;
  v_pos_name text;
  v_recipe_id uuid;
  v_portions numeric;
  v_norm text;
  v_recipe record;
  v_item record;
  v_level record;
  v_deduct numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_unit_cost numeric;
  v_line_count integer := 0;
  v_portion_total numeric := 0;
  v_remember jsonb;
  v_action text;
  v_existing_sha uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null then
    raise exception 'VENUE_REQUIRED' using errcode = '22023';
  end if;

  if p_sale_date is null then
    raise exception 'SALE_DATE_REQUIRED' using errcode = '22023';
  end if;

  if p_file_name is null or length(trim(p_file_name)) = 0 or length(trim(p_file_name)) > 260 then
    raise exception 'INVALID_FILE_NAME' using errcode = '22023';
  end if;

  if p_file_sha256 is null or p_file_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_FILE_SHA' using errcode = '22023';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 500 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  if p_remember is not null and jsonb_typeof(p_remember) <> 'array' then
    raise exception 'INVALID_REMEMBER' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Reject any prior import of the same file (applied or undone).
  select pi.id into v_existing_sha
  from public.pos_imports pi
  where pi.venue_id = p_venue_id
    and pi.file_sha256 = p_file_sha256
  limit 1;

  if v_existing_sha is not null then
    raise exception 'DUPLICATE_IMPORT' using errcode = 'P0001';
  end if;

  -- Aggregate portions by recipe on the server (never trust client ingredient qty).
  create temporary table if not exists tmp_pos_recipe_portions (
    recipe_id uuid primary key,
    portions numeric(14, 4) not null,
    price numeric(14, 2) not null default 0
  ) on commit drop;

  create temporary table if not exists tmp_pos_sale_lines (
    pos_name text not null,
    recipe_id uuid not null,
    portions numeric(14, 4) not null
  ) on commit drop;

  create temporary table if not exists tmp_pos_deductions (
    ingredient_id uuid primary key,
    qty numeric(14, 4) not null,
    unit_cost numeric(14, 4) not null default 0
  ) on commit drop;

  truncate tmp_pos_recipe_portions;
  truncate tmp_pos_sale_lines;
  truncate tmp_pos_deductions;

  for v_line in
    select value from jsonb_array_elements(p_lines)
  loop
    v_pos_name := nullif(trim(coalesce(v_line->>'pos_name', v_line->>'name', '')), '');
    begin
      v_recipe_id := nullif(v_line->>'recipe_id', '')::uuid;
    exception
      when others then
        raise exception 'INVALID_RECIPE_ID' using errcode = '22023';
    end;

    begin
      v_portions := coalesce(
        nullif(v_line->>'portions', '')::numeric,
        nullif(v_line->>'quantity', '')::numeric
      );
    exception
      when others then
        raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end;

    if v_pos_name is null or length(v_pos_name) > 200 then
      raise exception 'INVALID_POS_NAME' using errcode = '22023';
    end if;

    if v_recipe_id is null then
      raise exception 'RECIPE_REQUIRED' using errcode = '22023';
    end if;

    if v_portions is null
       or v_portions <= 0
       or v_portions > 1000000
       or round(v_portions, 4) <> v_portions then
      raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end if;

    select r.id, r.name, r.selling_price, r.workspace_id, r.venue_id
      into v_recipe
    from public.recipes r
    where r.id = v_recipe_id
      and r.venue_id = p_venue_id
      and r.workspace_id = v_workspace;

    if not found then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    insert into tmp_pos_sale_lines (pos_name, recipe_id, portions)
    values (v_pos_name, v_recipe_id, v_portions);

    insert into tmp_pos_recipe_portions (recipe_id, portions, price)
    values (v_recipe_id, v_portions, coalesce(v_recipe.selling_price, 0))
    on conflict (recipe_id) do update
      set portions = tmp_pos_recipe_portions.portions + excluded.portions;

    v_line_count := v_line_count + 1;
    v_portion_total := v_portion_total + v_portions;
  end loop;

  if v_line_count = 0 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  -- Build ingredient deductions from recipe_items only.
  for v_recipe in
    select recipe_id, portions from tmp_pos_recipe_portions
  loop
    for v_item in
      select ri.ingredient_id, ri.quantity, coalesce(i.price, 0) as unit_cost
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = v_recipe.recipe_id
        and i.venue_id = p_venue_id
        and i.workspace_id = v_workspace
    loop
      v_deduct := round(v_item.quantity * v_recipe.portions, 4);
      if v_deduct <= 0 then
        continue;
      end if;

      insert into tmp_pos_deductions (ingredient_id, qty, unit_cost)
      values (v_item.ingredient_id, v_deduct, v_item.unit_cost)
      on conflict (ingredient_id) do update
        set qty = round(tmp_pos_deductions.qty + excluded.qty, 4);
    end loop;
  end loop;

  -- Ensure + lock stock levels, then deduct (negative stock allowed).
  for v_item in
    select ingredient_id, qty, unit_cost
    from tmp_pos_deductions
    order by ingredient_id
  loop
    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      p_venue_id, v_workspace, v_item.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = p_venue_id
      and sl.ingredient_id = v_item.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    -- Roll used_today when the calendar day changed.
    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty - v_item.qty, 4);
    if p_sale_date = v_today then
      v_next_used := round(v_level.used_today + v_item.qty, 4);
    else
      v_next_used := v_level.used_today;
    end if;

    update public.stock_levels
    set
      qty = v_next_qty,
      used_today = v_next_used,
      used_on = v_today
    where id = v_level.id;

    insert into public.stock_moves (
      venue_id,
      workspace_id,
      ingredient_id,
      type,
      qty_delta,
      unit_cost,
      reason,
      note,
      sale_id,
      user_id,
      undone
    )
    values (
      p_venue_id,
      v_workspace,
      v_item.ingredient_id,
      'prodaja',
      -v_item.qty,
      v_item.unit_cost,
      'pos_import',
      left(trim(p_file_name), 200),
      v_sale_id,
      v_uid,
      false
    );
  end loop;

  insert into public.pos_imports (
    id,
    venue_id,
    workspace_id,
    sale_id,
    sale_date,
    file_name,
    file_sha256,
    status,
    line_count,
    portion_count,
    created_by
  )
  values (
    v_import_id,
    p_venue_id,
    v_workspace,
    v_sale_id,
    p_sale_date,
    trim(p_file_name),
    p_file_sha256,
    'applied',
    v_line_count,
    round(v_portion_total, 4),
    v_uid
  );

  insert into public.recipe_sales (
    venue_id,
    workspace_id,
    recipe_id,
    sale_id,
    import_id,
    sale_date,
    portions,
    price,
    pos_name,
    undone
  )
  select
    p_venue_id,
    v_workspace,
    sl.recipe_id,
    v_sale_id,
    v_import_id,
    p_sale_date,
    sl.portions,
    coalesce(rp.price, 0),
    sl.pos_name,
    false
  from tmp_pos_sale_lines sl
  join tmp_pos_recipe_portions rp on rp.recipe_id = sl.recipe_id;

  -- Remember mappings only for rows the client opted in.
  for v_remember in
    select value from jsonb_array_elements(coalesce(p_remember, '[]'::jsonb))
  loop
    v_pos_name := nullif(trim(coalesce(v_remember->>'pos_name', v_remember->>'name', '')), '');
    v_norm := public.normalize_pos_name(v_pos_name);
    if v_norm is null then
      continue;
    end if;

    v_action := coalesce(nullif(trim(v_remember->>'action'), ''), 'recipe');
    if v_action not in ('recipe', 'skip') then
      raise exception 'INVALID_REMEMBER_ACTION' using errcode = '22023';
    end if;

    v_recipe_id := null;
    if v_action = 'recipe' then
      begin
        v_recipe_id := nullif(v_remember->>'recipe_id', '')::uuid;
      exception
        when others then
          raise exception 'INVALID_REMEMBER_RECIPE' using errcode = '22023';
      end;
      if v_recipe_id is null then
        continue;
      end if;
      if not exists (
        select 1
        from public.recipes r
        where r.id = v_recipe_id
          and r.venue_id = p_venue_id
          and r.workspace_id = v_workspace
      ) then
        raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
      end if;
    end if;

    insert into public.pos_item_mappings (
      venue_id,
      workspace_id,
      pos_name,
      pos_name_norm,
      action,
      recipe_id
    )
    values (
      p_venue_id,
      v_workspace,
      left(v_pos_name, 200),
      v_norm,
      v_action,
      v_recipe_id
    )
    on conflict (venue_id, pos_name_norm) do update
      set
        pos_name = excluded.pos_name,
        action = excluded.action,
        recipe_id = excluded.recipe_id,
        updated_at = now();
  end loop;

  return jsonb_build_object(
    'import_id', v_import_id,
    'sale_id', v_sale_id,
    'line_count', v_line_count,
    'portion_count', round(v_portion_total, 4)
  );
end;
$$;

-- undo_pos_import: was is_member(..., 'cook') in 20261221120000_pos_import.sql; returns cost/price data -> chef.
create or replace function public.undo_pos_import(p_import_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_import public.pos_imports%rowtype;
  v_move record;
  v_level record;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_restore numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_move_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_import_id is null then
    raise exception 'IMPORT_REQUIRED' using errcode = '22023';
  end if;

  select * into v_import
  from public.pos_imports pi
  where pi.id = p_import_id
  for update;

  if not found then
    raise exception 'IMPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_import.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_import.workspace_id, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if v_import.status = 'undone' then
    return jsonb_build_object(
      'import_id', v_import.id,
      'sale_id', v_import.sale_id,
      'status', 'undone',
      'already_undone', true
    );
  end if;

  for v_move in
    select sm.id, sm.ingredient_id, sm.qty_delta, sm.undone
    from public.stock_moves sm
    where sm.venue_id = v_import.venue_id
      and sm.sale_id = v_import.sale_id
      and sm.type = 'prodaja'
      and sm.undone = false
    order by sm.ingredient_id, sm.id
    for update
  loop
    v_restore := abs(v_move.qty_delta);

    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      v_import.venue_id, v_import.workspace_id, v_move.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = v_import.venue_id
      and sl.ingredient_id = v_move.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty + v_restore, 4);
    v_next_used := greatest(0, round(v_level.used_today - v_restore, 4));

    update public.stock_levels
    set qty = v_next_qty, used_today = v_next_used, used_on = v_today
    where id = v_level.id;

    update public.stock_moves
    set undone = true
    where id = v_move.id;

    v_move_count := v_move_count + 1;
  end loop;

  update public.recipe_sales
  set undone = true
  where import_id = v_import.id
    and undone = false;

  update public.pos_imports
  set status = 'undone', undone_at = now()
  where id = v_import.id;

  return jsonb_build_object(
    'import_id', v_import.id,
    'sale_id', v_import.sale_id,
    'status', 'undone',
    'moves_restored', v_move_count,
    'already_undone', false
  );
end;
$$;

-- normativ_sales: was is_member(..., 'cook') in 20261222120000_normativ_sales.sql; returns cost/price data -> chef.
create or replace function public.normativ_sales(
  p_venue_id uuid,
  p_from date,
  p_to date
)
returns table (
  recipe_id uuid,
  portions numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_from is null or p_to is null then
    raise exception 'INVALID_ARGS' using errcode = '22023';
  end if;

  if p_from > p_to then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'accounting_norms')
     and not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  return query
  select
    rs.recipe_id,
    sum(rs.portions)::numeric as portions
  from public.recipe_sales rs
  where rs.venue_id = p_venue_id
    and rs.workspace_id = v_workspace
    and rs.undone = false
    and rs.sale_date >= p_from
    and rs.sale_date <= p_to
  group by rs.recipe_id
  order by rs.recipe_id;
end;
$$;

-- refresh_recipe_cost_snapshot: was is_member(..., 'cook') in 20261213120300_premium_feature_guards.sql; returns cost/price data -> chef.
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
  v_item record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.portions, r.selling_price_net, r.target_food_cost_pct, r.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes r
  where r.id = p_recipe_id and (
    current_setting('role') in ('none', 'service_role')
    or public.is_member(r.workspace_id, 'chef')
  );

  if v_workspace is null then
    if current_setting('role') not in ('none', 'service_role') then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    return;
  end if;

  if current_setting('role') = 'authenticated' then
    perform tenant_private.require_billing_feature(v_workspace, 'foodCostAlarm');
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

  for v_item in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      v_item.quantity,
      v_item.unit,
      v_item.price,
      v_item.unit,
      coalesce(v_item.waste_percent, 0)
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

$migration_sql$;
end
$apply_migration$;
