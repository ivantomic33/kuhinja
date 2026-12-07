-- =============================================================================
-- Recipe quantities are for the whole recipe (recipes.portions portions), as
-- in normativi, cook view, scaler and recipe_cost_snapshot.
-- 1. apply_pos_import deducted item.quantity × sold portions, i.e. a whole
--    batch per sold portion. Now: item.quantity / recipes.portions × sold.
--    Body is otherwise identical to 20261228120000_cook_price_isolation.sql.
-- 2. selling_price_net was only backfilled once; app writes selling_price.
--    Keep it in sync so alerts, dashboard and record_manual_sale see prices.
-- =============================================================================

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
      select ri.ingredient_id, ri.quantity / r.portions as quantity, coalesce(i.price, 0) as unit_cost
      from public.recipe_items ri
      join public.recipes r on r.id = ri.recipe_id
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

-- ---------------------------------------------------------------------------
-- selling_price_net follows selling_price (app has one price field).
-- ---------------------------------------------------------------------------
create or replace function public.recipes_sync_selling_price_net()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.selling_price_net := case when new.selling_price > 0 then new.selling_price end;
  return new;
end;
$$;

revoke all on function public.recipes_sync_selling_price_net() from public, anon, authenticated;

drop trigger if exists recipes_sync_selling_price_net on public.recipes;
create trigger recipes_sync_selling_price_net
  before insert or update of selling_price on public.recipes
  for each row execute function public.recipes_sync_selling_price_net();

update public.recipes
set selling_price_net = case when selling_price > 0 then selling_price end
where selling_price_net is distinct from (case when selling_price > 0 then selling_price end);
