-- Update 2.1 group 7: search_path = '' for every remaining SECURITY DEFINER
-- function in public and tenant_private (S8).
--
-- Each function below is the latest definition (newest migration named in the
-- comment above it) with `set search_path = public` replaced by
-- `set search_path = ''`. All bodies were checked: every table, view, function
-- and %rowtype reference is already schema-qualified (public., auth.,
-- tenant_private.), dynamic SQL already formats `public.%I`, and the remaining
-- unqualified calls are pg_catalog built-ins (now, coalesce, jsonb_*, format,
-- gen_random_uuid, ...). Signatures, volatility, bodies, owners and grants are
-- unchanged (create or replace keeps the existing ACL).
--
-- Already converted earlier in Update 2.1 and therefore not repeated here:
-- create_table_reservation (7 args), confirm_table_reservation,
-- public_reservation_venue(s), create_workspace, enforce_free_limit,
-- enforce_stock_item_limit, get_entitlements, schedule_rank, workspace_plan,
-- tenant_private.workspace_has_feature, enforce_workspace_invite_limit.

-- public.enforce_price_history_plan()  (latest: 20261201120000_enforce_plan_limits.sql)
create or replace function public.enforce_price_history_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_plan text;
begin
  select v.owner_id
  into v_owner_id
  from public.ingredients i
  join public.venues v on v.id = i.venue_id
  where i.id = new.ingredient_id;

  if v_owner_id is null then
    raise exception 'Ingredient venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');

  -- Pro / team / business (legacy premium normalized in effective_owner_plan)
  if v_plan in ('pro', 'team', 'business') then
    return new;
  end if;

  raise exception 'LIMIT_REACHED:FREE_LIMIT_PRICE_HISTORY: price history requires Pro';
end;
$$;

-- public.effective_owner_plan(uuid)  (latest: 20261204121200_billing_entitlements.sql)
create or replace function public.effective_owner_plan(p_owner_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when auth.uid() = p_owner_id or current_setting('role') in ('none', 'service_role')
    then coalesce((select plan from public.billing_entitlement_row(p_owner_id)), 'free')
    else 'free' end
$$;

-- public.list_workspace_members(uuid)  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.list_workspace_members(p_workspace_id uuid)
returns table (
  workspace_id uuid,
  user_id uuid,
  role text,
  created_at timestamptz,
  full_name text,
  email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    wm.workspace_id,
    wm.user_id,
    wm.role,
    wm.created_at,
    coalesce(p.full_name, '') as full_name,
    coalesce(u.email, '') as email
  from public.workspace_members wm
  left join public.profiles p on p.id = wm.user_id
  left join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by public.workspace_role_rank(wm.role) desc, wm.created_at, wm.user_id;
end;
$$;

-- public.set_schedule_location_workspace_from_owner()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_schedule_location_workspace_from_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select wm.workspace_id into new.workspace_id
    from public.workspace_members wm
    where wm.user_id = new.owner_id and wm.role = 'owner'
    order by wm.created_at
    limit 1;
  end if;
  return new;
end;
$$;

-- public.set_venue_workspace_from_owner()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_venue_workspace_from_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select wm.workspace_id into new.workspace_id
    from public.workspace_members wm
    where wm.user_id = new.owner_id and wm.role = 'owner'
    order by wm.created_at
    limit 1;
  end if;
  return new;
end;
$$;

-- public.set_workspace_id_from_ingredient()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_workspace_id_from_ingredient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select i.workspace_id into new.workspace_id
    from public.ingredients i where i.id = new.ingredient_id;
  end if;
  return new;
end;
$$;

-- public.set_workspace_id_from_recipe()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_workspace_id_from_recipe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select r.workspace_id into new.workspace_id
    from public.recipes r where r.id = new.recipe_id;
  end if;
  return new;
end;
$$;

-- public.set_workspace_id_from_run()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_workspace_id_from_run()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select r.workspace_id into new.workspace_id
    from public.checklist_runs r where r.id = new.run_id;
  end if;
  return new;
end;
$$;

-- public.set_workspace_id_from_schedule_location()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_workspace_id_from_schedule_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select l.workspace_id into new.workspace_id
    from public.schedule_locations l where l.id = new.location_id;
  end if;
  return new;
end;
$$;

-- public.set_workspace_id_from_venue()  (latest: 20261205120200_workspaces_rls.sql)
create or replace function public.set_workspace_id_from_venue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null then
    select v.workspace_id into new.workspace_id
    from public.venues v
    where v.id = new.venue_id;
  end if;
  return new;
end;
$$;

-- public.waste_entries_before_insert()  (latest: 20261209120000_waste_schema.sql)
create or replace function public.waste_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_price numeric;
  v_unit text;
  v_portion numeric;
  v_db_cost numeric;
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;

  if new.created_at is null then
    new.created_at := now();
  end if;

  if new.ingredient_id is not null then
    select i.name, i.price, i.unit
      into v_name, v_price, v_unit
    from public.ingredients i
    where i.id = new.ingredient_id
      and i.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := v_unit;
    end if;

    v_db_cost := coalesce(v_price, 0);

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      -- Online path: client must not invent a different unit cost.
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
    -- Offline path (client_id set): keep cached snapshot from capture time.

  elsif new.recipe_id is not null then
    select r.name into v_name
    from public.recipes r
    where r.id = new.recipe_id
      and r.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := 'kom';
    end if;

    select s.portion_cost into v_portion
    from public.recipe_cost_snapshot s
    where s.recipe_id = new.recipe_id;

    if v_portion is null then
      -- Attempt refresh once (F3 helper).
      perform public.refresh_recipe_cost_snapshot(new.recipe_id);
      select s.portion_cost into v_portion
      from public.recipe_cost_snapshot s
      where s.recipe_id = new.recipe_id;
    end if;

    if v_portion is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;

    v_db_cost := v_portion;

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
  else
    raise exception 'SUBJECT_REQUIRED' using errcode = '22023';
  end if;

  if new.unit_cost_snapshot is null or new.unit_cost_snapshot < 0 then
    raise exception 'INVALID_UNIT_COST' using errcode = '22023';
  end if;

  return new;
end;
$$;

-- public.waste_entries_reject_mutation()  (latest: 20261209120000_waste_schema.sql)
create or replace function public.waste_entries_reject_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'WASTE_IMMUTABLE'
    using errcode = 'P0001',
          hint = 'Waste entries cannot be updated or deleted; use a correction row.';
end;
$$;

-- public.apply_ingredient_price_internal(uuid,numeric,text)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.apply_ingredient_price_internal(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_recipe_id uuid;
  v_old_price numeric;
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

  if current_setting('role') not in ('none', 'service_role')
     and not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id;

  if v_old_price is not distinct from p_new_price
     or not tenant_private.workspace_has_feature(v_workspace, 'stockRestock') then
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

-- public.assert_same_workspace()  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.assert_same_workspace()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb;
  v_workspace uuid := (v_new->>'workspace_id')::uuid;
  v_parent_workspace uuid;
  v_parent_id uuid;
  v_pos integer;
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    if v_new ? 'workspace_id' then
      if (v_old->>'workspace_id')::uuid is distinct from v_workspace then
        raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
      end if;
    else
      execute format('select workspace_id from public.%I where id = $1', tg_argv[1])
        into v_workspace using (v_old->>tg_argv[0])::uuid;
    end if;
  end if;

  for v_pos in 0..(tg_nargs - 1) by 2 loop
    v_parent_id := (v_new->>tg_argv[v_pos])::uuid;
    if v_parent_id is null then
      continue;
    end if;

    execute format('select workspace_id from public.%I where id = $1 for key share', tg_argv[v_pos + 1])
      into v_parent_workspace using v_parent_id;
    if v_parent_workspace is null or
       (v_workspace is not null and v_workspace <> v_parent_workspace) then
      raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
    end if;
    v_workspace := v_parent_workspace;
  end loop;

  if v_new ? 'workspace_id' then
    new.workspace_id := v_workspace;
  end if;
  return new;
end;
$$;

-- public.check_food_cost_alert(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.check_food_cost_alert(p_recipe_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_snap record;
  v_name text;
  v_diff numeric;
begin
  if p_recipe_id is null then
    return;
  end if;

  if current_setting('role') not in ('none', 'service_role') and not exists (
    select from public.recipes r where r.id = p_recipe_id
      and public.is_member(r.workspace_id, 'chef')
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into v_snap
  from public.refresh_recipe_cost_snapshot(p_recipe_id)
  limit 1;

  if v_snap is null or v_snap.skipped or v_snap.food_cost_pct is null then
    return;
  end if;

  if v_snap.selling_price_net is null or v_snap.selling_price_net <= 0 then
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_snap.workspace_id, 'foodCostAlarm') then
    return;
  end if;

  if v_snap.food_cost_pct <= v_snap.target_food_cost_pct then
    return;
  end if;

  -- Crossing rule: previous must be null or at/under target.
  if v_snap.old_food_cost_pct is not null
     and v_snap.old_food_cost_pct > v_snap.target_food_cost_pct then
    return;
  end if;

  -- Already has an active unread alert.
  if exists (
    select 1
    from public.alerts a
    where a.kind = 'food_cost_over_target'
      and a.subject_id = p_recipe_id
      and a.read_at is null
  ) then
    return;
  end if;

  select name into v_name from public.recipes where id = p_recipe_id;
  v_diff := v_snap.food_cost_pct - v_snap.target_food_cost_pct;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_snap.workspace_id,
    'food_cost_over_target',
    p_recipe_id,
    jsonb_build_object(
      'recipe_name', coalesce(v_name, ''),
      'portion_cost', v_snap.portion_cost,
      'selling_price_net', v_snap.selling_price_net,
      'food_cost_pct', v_snap.food_cost_pct,
      'target_food_cost_pct', v_snap.target_food_cost_pct,
      'diff_pct', v_diff
    )
  )
  on conflict do nothing;
end;
$$;

-- public.check_low_stock_alert(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.check_low_stock_alert(p_ingredient_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_prev numeric;
begin
  if p_ingredient_id is null then
    return;
  end if;

  select
    i.id,
    i.workspace_id,
    i.name,
    i.unit,
    i.par_level,
    i.current_stock
  into v_row
  from public.ingredients i
  where i.id = p_ingredient_id;

  if v_row.id is null or v_row.par_level is null then
    return;
  end if;

  if current_setting('role') not in ('none', 'service_role')
     and not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  -- Resolved: stock back at/above par → mark unread low_stock alerts read.
  if v_row.current_stock >= v_row.par_level then
    update public.alerts
    set read_at = now()
    where kind = 'low_stock'
      and subject_id = p_ingredient_id
      and read_at is null;
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_row.workspace_id, 'stockAlerts') then
    return;
  end if;

  -- Crossing detection uses session GUC set by adjust_stock before update.
  begin
    v_prev := nullif(current_setting('treuplate.stock_prev', true), '')::numeric;
  exception
    when others then
      v_prev := null;
  end;

  -- If previous was already under par, do not open a new alert.
  if v_prev is not null and v_prev < v_row.par_level then
    return;
  end if;

  if exists (
    select 1
    from public.alerts a
    where a.kind = 'low_stock'
      and a.subject_id = p_ingredient_id
      and a.read_at is null
  ) then
    return;
  end if;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_row.workspace_id,
    'low_stock',
    p_ingredient_id,
    jsonb_build_object(
      'ingredient_name', coalesce(v_row.name, ''),
      'current_stock', v_row.current_stock,
      'par_level', v_row.par_level,
      'unit', coalesce(v_row.unit, '')
    )
  )
  on conflict do nothing;
end;
$$;

-- public.is_venue_owner(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.is_venue_owner(p_venue_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select from public.venues v
    where v.id = p_venue_id and v.owner_id = (select auth.uid())
      and public.is_member(v.workspace_id, 'cook')
  );
$$;

-- public.log_ingredient_price_change()  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.log_ingredient_price_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.price is not null
     and tenant_private.workspace_has_feature(new.workspace_id, 'stockRestock')
     and (tg_op = 'INSERT' or new.price is distinct from old.price) then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (new.id, new.price, new.workspace_id);
  end if;
  return new;
end;
$$;

-- public.published_recipe_allergens(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.published_recipe_allergens(p_recipe_id uuid)
returns table (
  allergen_code text,
  presence text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_published boolean;
  v_show boolean;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.published, r.show_allergens_public
  into v_workspace, v_published, v_show
  from public.recipes r
  where r.id = p_recipe_id;

  if v_workspace is null then
    return;
  end if;

  if not coalesce(v_published, false) then
    return;
  end if;

  if not coalesce(v_show, false) then
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_workspace, 'allergens') then
    return;
  end if;

  return query
  select
    ia.allergen_code,
    case
      when bool_or(ia.presence = 'contains') then 'contains'
      else 'trace'
    end as presence
  from public.recipe_items ri
  join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
  where ri.recipe_id = p_recipe_id
  group by ia.allergen_code
  order by ia.allergen_code;
end;
$$;

-- public.workspace_member_limit(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select case when public.is_member(p_workspace_id, 'cook')
    then coalesce(tenant_private.workspace_member_limit(p_workspace_id), 1)
    else 0 end;
$$;

-- public.workspace_member_seat_count(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function public.workspace_member_seat_count(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select case when public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_member_seat_count(p_workspace_id)
    else 0 end;
$$;

-- tenant_private.workspace_member_seat_count(uuid)  (latest: 20261213120200_tenant_isolation.sql)
create or replace function tenant_private.workspace_member_seat_count(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    (select count(*)::integer from public.workspace_members where workspace_id = p_workspace_id)
    + (select count(*)::integer from public.workspace_invites
       where workspace_id = p_workspace_id
         and accepted_at is null
         and expires_at > now())
  );
$$;

-- public.adjust_stock(uuid,numeric,text,text,uuid,boolean)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function public.adjust_stock(
  p_ingredient_id uuid,
  p_delta numeric,
  p_reason text,
  p_note text default null,
  p_purchase_order_id uuid default null,
  p_allow_negative boolean default false
)
returns public.ingredients
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.ingredients;
  v_prev numeric;
  v_next numeric;
  v_workspace uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'INVALID_DELTA' using errcode = '22023';
  end if;
  if p_delta in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or abs(p_delta) >= 10000000000
     or round(p_delta, 4) <> p_delta then
    raise exception 'INVALID_DELTA_PRECISION' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in (
    'prijem', 'potrosnja', 'popis', 'greska_popisa', 'otpad', 'korekcija'
  ) then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  select * into v_row
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_workspace := v_row.workspace_id;
  if v_workspace is null or not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_workspace, case
    when p_reason in ('popis', 'greska_popisa', 'korekcija') then 'stockInventory'
    else 'stockAlerts'
  end);

  v_prev := coalesce(v_row.current_stock, 0);
  v_next := v_prev + p_delta;

  -- Default: never store negative stock. greska_popisa + allow_negative is an open
  -- owner decision and remains blocked by ingredients_current_stock_check.
  if v_next < 0 then
    raise exception 'NEGATIVE_STOCK' using errcode = 'P0001';
  end if;

  -- Expose previous stock to check_low_stock_alert (crossing rule).
  perform set_config('treuplate.stock_prev', v_prev::text, true);

  update public.ingredients
  set current_stock = v_next
  where id = p_ingredient_id
  returning * into v_row;

  insert into public.stock_movements (
    workspace_id,
    ingredient_id,
    delta,
    reason,
    note,
    purchase_order_id,
    created_by
  ) values (
    v_workspace,
    p_ingredient_id,
    p_delta,
    p_reason,
    nullif(trim(coalesce(p_note, '')), ''),
    p_purchase_order_id,
    auth.uid()
  );

  -- Mirror legacy stock_levels.qty when a row exists (trebovanje UI).
  update public.stock_levels sl
  set qty = v_row.current_stock,
      updated_at = now()
  where sl.ingredient_id = p_ingredient_id;

  perform public.check_low_stock_alert(p_ingredient_id);

  return v_row;
end;
$$;

-- public.allocate_purchase_order_number(uuid)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function public.allocate_purchase_order_number(p_workspace_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next integer;
begin
  if p_workspace_id is null then
    raise exception 'WORKSPACE_REQUIRED' using errcode = '22023';
  end if;
  if not public.is_member(p_workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(p_workspace_id, 'stockAlerts');

  insert into public.order_counters (workspace_id, last_number)
  values (p_workspace_id, 0)
  on conflict (workspace_id) do nothing;

  update public.order_counters
  set last_number = last_number + 1
  where workspace_id = p_workspace_id
  returning last_number into v_next;

  if v_next is null then
    raise exception 'COUNTER_FAILED' using errcode = 'P0001';
  end if;

  return v_next;
end;
$$;

-- public.mark_alert_read(uuid)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function public.mark_alert_read(p_alert_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_updated int;
  v_kind text;
begin
  if p_alert_id is null then
    raise exception 'INVALID_ALERT_ID' using errcode = '22023';
  end if;

  select workspace_id, kind into v_workspace, v_kind
  from public.alerts
  where id = p_alert_id;

  if v_workspace is null then
    return false;
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_workspace, case v_kind when 'low_stock' then 'stockAlerts' else 'foodCostAlarm' end);

  update public.alerts
  set read_at = now()
  where id = p_alert_id
    and read_at is null;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

-- public.mark_purchase_order_sent(uuid,text)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function public.mark_purchase_order_sent(
  p_order_id uuid,
  p_sent_to text default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_row.workspace_id, 'stockAlerts');

  update public.purchase_orders
  set
    status = 'poslato',
    sent_at = now(),
    sent_to = nullif(trim(coalesce(p_sent_to, '')), '')
  where id = p_order_id
    and status = 'nacrt'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_DRAFT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

-- public.revert_purchase_order_sent(uuid)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function public.revert_purchase_order_sent(p_order_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_row.workspace_id, 'stockAlerts');

  update public.purchase_orders
  set
    status = 'nacrt',
    sent_at = null,
    sent_to = null
  where id = p_order_id
    and status = 'poslato'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

-- tenant_private.require_billing_feature(uuid,text)  (latest: 20261213120300_premium_feature_guards.sql)
create or replace function tenant_private.require_billing_feature(p_workspace_id uuid, p_feature text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not tenant_private.workspace_has_feature(p_workspace_id, p_feature) then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
end;
$$;

-- public.workspace_has_feature(uuid,text)  (latest: 20261220120000_plans_team_business.sql)
create or replace function public.workspace_has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when current_setting('role') = 'service_role'
                   or public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_has_feature(p_workspace_id, p_feature)
    else false end;
$$;

-- tenant_private.workspace_member_limit(uuid)  (latest: 20261220120000_plans_team_business.sql)
create or replace function tenant_private.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select public.plan_member_limit((select ent.plan from public.billing_entitlement_row(wm.user_id) ent))
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.role = 'owner'
  order by wm.created_at, wm.user_id
  limit 1;
$$;

-- public.handle_new_user()  (latest: 20261223120000_pilot_entitlements.sql)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_venue_name text;
  v_workspace_id uuid;
  v_pilot_requested boolean;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');
  v_pilot_requested := lower(coalesce(new.raw_user_meta_data ->> 'pilot_requested', ''))
    in ('true', '1', 'yes', 'on');

  insert into public.profiles (id, full_name, pilot_requested_at)
  values (
    new.id,
    coalesce(v_full_name, ''),
    case when v_pilot_requested then now() else null end
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        pilot_requested_at = coalesce(public.profiles.pilot_requested_at, excluded.pilot_requested_at),
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name
       or (public.profiles.pilot_requested_at is null and excluded.pilot_requested_at is not null);

  select wm.workspace_id into v_workspace_id
  from public.workspace_members wm
  where wm.user_id = new.id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name, created_by)
    values ('Moja kuhinja', new.id)
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner')
    on conflict do nothing;
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  select new.id, coalesce(v_venue_name, 'Moj lokal'), v_workspace_id
  where not exists (
    select 1 from public.venues v where v.owner_id = new.id
  );

  return new;
end;
$$;

-- public.claim_billing_lock(text,text)  (latest: 20261224120000_billing_lock_rpc.sql)
create or replace function public.claim_billing_lock(p_key text, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  claimed integer;
begin
  insert into public.billing_locks as held(key, token, expires_at)
    values (p_key, p_token::uuid, clock_timestamp() + interval '5 minutes')
  on conflict (key) do update
    set token = excluded.token, expires_at = excluded.expires_at, authorized_session_id = null
    where held.expires_at <= clock_timestamp();
  get diagnostics claimed = row_count;
  return claimed > 0;
end
$$;

-- public.release_billing_lock(text,text)  (latest: 20261224120000_billing_lock_rpc.sql)
create or replace function public.release_billing_lock(p_key text, p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.billing_locks where key = p_key and token = p_token::uuid
$$;

-- public.refresh_recipe_cost_snapshot(uuid)  (latest: 20261228120000_cook_price_isolation.sql)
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
set search_path = ''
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

-- public.haccp_entries_before_insert()  (latest: 20270110120000_haccp_log.sql)
create or replace function public.haccp_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_by := auth.uid();
  new.created_at := now();
  select coalesce(nullif(trim(p.full_name), ''), u.email, '')
    into new.created_by_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = new.created_by;
  new.created_by_name := coalesce(new.created_by_name, '');
  return new;
end;
$$;

-- public.haccp_entries_reject_mutation()  (latest: 20270110120000_haccp_log.sql)
create or replace function public.haccp_entries_reject_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'HACCP_IMMUTABLE'
    using errcode = 'P0001',
          hint = 'HACCP entries cannot be updated or deleted; add a new entry with a note.';
end;
$$;

-- public.receive_purchase_order(uuid,jsonb)  (latest: 20270113120000_receive_po_closes_requests.sql)
create or replace function public.receive_purchase_order(
  p_order_id uuid,
  p_lines jsonb
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.purchase_orders;
  v_line jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_price numeric;
  v_item record;
  v_all_received boolean;
  v_count int;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  select po.* into v_order
  from public.purchase_orders po
  where po.id = p_order_id and public.is_member(po.workspace_id, 'chef')
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform tenant_private.require_billing_feature(v_order.workspace_id, 'stockAlerts');

  if v_order.status = 'primljeno' then
    raise exception 'ORDER_ALREADY_RECEIVED' using errcode = 'P0001';
  end if;

  if v_order.status not in ('poslato', 'nacrt') then
    raise exception 'ORDER_NOT_RECEIVABLE' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    begin
      v_item_id := (v_line ->> 'item_id')::uuid;
    exception
      when others then
        raise exception 'INVALID_ITEM_ID' using errcode = '22023';
    end;

    begin
      v_qty := (v_line ->> 'qty_received')::numeric;
    exception
      when others then
        raise exception 'INVALID_QTY' using errcode = '22023';
    end;

    if v_qty is null or v_qty < 0 or round(v_qty, 4) <> v_qty then
      raise exception 'INVALID_QTY' using errcode = '22023';
    end if;

    if v_line ? 'unit_price' and nullif(v_line ->> 'unit_price', '') is not null then
      begin
        v_price := (v_line ->> 'unit_price')::numeric;
      exception
        when others then
          raise exception 'INVALID_PRICE' using errcode = '22023';
      end;
      if v_price is null or v_price < 0 or round(v_price, 2) <> v_price then
        raise exception 'INVALID_PRICE' using errcode = '22023';
      end if;
    else
      v_price := null;
    end if;

    select poi.*
    into v_item
    from public.purchase_order_items poi
    where poi.id = v_item_id
      and poi.purchase_order_id = p_order_id
    for update;

    if not found then
      raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_item.ingredient_id is not null and not exists (
      select from public.ingredients i
      where i.id = v_item.ingredient_id and i.workspace_id = v_order.workspace_id
    ) then
      raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
    end if;

    -- Idempotent line: if already fully recorded with same qty, skip stock again.
    if v_item.qty_received is not null and v_item.qty_received = v_qty then
      if v_price is not null and v_item.unit_price_received is distinct from v_price then
        update public.purchase_order_items
        set unit_price_received = v_price
        where id = v_item_id;
        if v_item.ingredient_id is not null and v_price > 0 then
          perform public.apply_ingredient_price_internal(
            v_item.ingredient_id,
            v_price,
            'prijem narudžbenice'
          );
        end if;
      end if;
      continue;
    end if;

    -- Prevent double-adding stock on partial re-entry: only apply delta of new receipt.
    if v_item.qty_received is not null then
      raise exception 'ITEM_ALREADY_RECEIVED' using errcode = 'P0001';
    end if;

    update public.purchase_order_items
    set
      qty_received = v_qty,
      unit_price_received = v_price
    where id = v_item_id;

    if v_qty > 0 then
      if v_item.ingredient_id is null then
        raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
      end if;

      perform public.adjust_stock(
        v_item.ingredient_id,
        v_qty,
        'prijem',
        'prijem narudžbenice',
        p_order_id,
        false
      );

      if v_price is not null and v_price > 0 then
        perform public.apply_ingredient_price_internal(
          v_item.ingredient_id,
          v_price,
          'prijem narudžbenice'
        );
      end if;
    end if;
  end loop;

  select bool_and(qty_received is not null), count(*)::int
  into v_all_received, v_count
  from public.purchase_order_items
  where purchase_order_id = p_order_id;

  if v_count = 0 then
    raise exception 'ORDER_EMPTY' using errcode = 'P0001';
  end if;

  if v_all_received then
    update public.purchase_orders
    set
      status = 'primljeno',
      received_at = now()
    where id = p_order_id
    returning * into v_order;

    -- Linked trebovanje requests are received with the order (§6.2).
    update public.stock_requests
    set status = 'primljeno'
    where purchase_order_id = p_order_id
      and workspace_id = v_order.workspace_id
      and status = 'naruceno';
  else
    -- Partial: ensure at least poslato
    update public.purchase_orders
    set status = case when status = 'nacrt' then 'poslato' else status end
    where id = p_order_id
    returning * into v_order;
  end if;

  return v_order;
end;
$$;

-- public.save_floor_tables(uuid,jsonb)  (latest: 20270116120000_floor_tables.sql)
create or replace function public.save_floor_tables(p_workspace_id uuid, p_tables jsonb)
returns setof public.floor_tables
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_tables) is distinct from 'array' or jsonb_array_length(p_tables) > 200 then
    raise exception 'INVALID_TABLES' using errcode = '22023';
  end if;

  -- One save at a time per workspace.
  perform 1 from public.workspaces where id = p_workspace_id for update;

  delete from public.floor_tables f
  where f.workspace_id = p_workspace_id
    and f.id not in (
      select t.id from jsonb_to_recordset(p_tables) as t(id uuid) where t.id is not null
    );

  return query
  insert into public.floor_tables as f (id, workspace_id, name, shape, seats, x, y, rotation, zone)
  select
    -- An id from another workspace never matches: it becomes a new row here.
    case when exists (
      select 1 from public.floor_tables e where e.id = t.id and e.workspace_id = p_workspace_id
    ) then t.id else gen_random_uuid() end,
    p_workspace_id, trim(t.name), t.shape, t.seats, t.x, t.y, t.rotation, coalesce(t.zone, 'sala')
  from jsonb_to_recordset(p_tables)
    as t(id uuid, name text, shape text, seats smallint, x integer, y integer, rotation smallint, zone text)
  on conflict (id) do update set
    name = excluded.name,
    shape = excluded.shape,
    seats = excluded.seats,
    x = excluded.x,
    y = excluded.y,
    rotation = excluded.rotation,
    zone = excluded.zone,
    updated_at = now()
  returning f.*;
end;
$$;

-- public.save_floor_layout(uuid,integer,integer,jsonb,jsonb)  (latest: 20270117120000_floor_plans.sql)
create or replace function public.save_floor_layout(
  p_workspace_id uuid,
  p_width integer,
  p_height integer,
  p_items jsonb,
  p_tables jsonb
)
returns setof public.floor_tables
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  perform 1 from public.workspaces where id = p_workspace_id for update;

  insert into public.floor_plans as fp (workspace_id, width, height, items)
  values (p_workspace_id, p_width, p_height, coalesce(p_items, '[]'::jsonb))
  on conflict (workspace_id) do update set
    width = excluded.width,
    height = excluded.height,
    items = excluded.items,
    updated_at = now();

  return query select * from public.save_floor_tables(p_workspace_id, p_tables);
end;
$$;

-- public.save_venue_menu(uuid,jsonb)  (latest: 20270118120000_table_reservations.sql)
create or replace function public.save_venue_menu(p_workspace_id uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  insert into public.venue_menus as vm (workspace_id, items)
  values (p_workspace_id, coalesce(p_items, '[]'::jsonb))
  on conflict (workspace_id) do update set items = excluded.items, updated_at = now();
end;
$$;

-- public.set_floor_table_available(uuid,boolean)  (latest: 20270118120000_table_reservations.sql)
create or replace function public.set_floor_table_available(p_table_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.floor_tables where id = p_table_id;
  if v_workspace is null or auth.uid() is null or not public.is_member(v_workspace, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(v_workspace, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  update public.floor_tables set available = coalesce(p_available, true), updated_at = now() where id = p_table_id;
end;
$$;

-- public.set_reservation_minutes(uuid,integer)  (latest: 20270119120000_reservation_slots.sql)
create or replace function public.set_reservation_minutes(p_workspace_id uuid, p_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  insert into public.floor_plans as fp (workspace_id, reservation_minutes)
  values (p_workspace_id, p_minutes)
  on conflict (workspace_id) do update set reservation_minutes = excluded.reservation_minutes, updated_at = now();
end;
$$;

-- public.set_table_reservation_status(uuid,text)  (latest: 20270119120000_reservation_slots.sql)
create or replace function public.set_table_reservation_status(p_reservation_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.table_reservations where id = p_reservation_id;
  if v_workspace is null or auth.uid() is null or not public.is_member(v_workspace, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_status not in ('confirmed', 'rejected', 'done', 'cancelled') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  update public.table_reservations
  set status = p_status, updated_at = now()
  where id = p_reservation_id
    and status = any (case when p_status in ('confirmed', 'rejected') then array['pending'] else array['pending', 'confirmed'] end);
end;
$$;

-- public.accept_workspace_invite(text)  (latest: 20270120120000_api_mfa.sql)
create or replace function public.accept_workspace_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_invite public.workspace_invites%rowtype;
  v_limit integer;
  v_seats integer;
  v_workspace_id uuid;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select i.workspace_id into v_workspace_id
  from public.workspace_invites i
  where i.token_hash = p_token_hash;

  perform from public.workspaces w where w.id = v_workspace_id for update;

  select * into v_invite
  from public.workspace_invites i
  where i.token_hash = p_token_hash and i.workspace_id = v_workspace_id
  for update;

  if not found
     or v_invite.accepted_at is not null
     or v_invite.expires_at <= now() then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  if lower(trim(v_invite.email)) is distinct from v_email then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_invite.workspace_id and wm.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  v_limit := coalesce(tenant_private.workspace_member_limit(v_invite.workspace_id), 1);

  -- The pending invitation already occupies the seat being converted to membership.
  v_seats := tenant_private.workspace_member_seat_count(v_invite.workspace_id);
  if v_seats > v_limit then
    raise exception 'MEMBER_LIMIT' using errcode = 'P0001';
  end if;

  update public.workspace_invites
  set accepted_at = now(), accepted_by = v_uid
  where id = v_invite.id
    and accepted_at is null
    and expires_at > now();

  if not found then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_uid, v_invite.role);

  return v_invite.workspace_id;
end;
$$;

-- public.is_member(uuid,text)  (latest: 20270120120000_api_mfa.sql)
create or replace function public.is_member(p_workspace_id uuid, p_min_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_workspace_id is null then false
    when p_min_role is null or p_min_role not in ('cook', 'chef', 'manager', 'owner') then false
    when auth.uid() is null or not public.mfa_satisfied() then false
    else exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = p_workspace_id
        and wm.user_id = auth.uid()
        and public.workspace_role_rank(wm.role) >= public.workspace_role_rank(p_min_role)
    )
  end;
$$;

-- public.lookup_workspace_invite(text)  (latest: 20270120120000_api_mfa.sql)
create or replace function public.lookup_workspace_invite(p_token_hash text)
returns table (
  id uuid,
  workspace_id uuid,
  email text,
  role text,
  expires_at timestamptz,
  accepted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_token_hash is null or length(p_token_hash) < 32 then
    return;
  end if;

  return query
  select i.id, i.workspace_id, i.email, i.role, i.expires_at, i.accepted_at
  from public.workspace_invites i
  where i.token_hash = p_token_hash
  limit 1;
end;
$$;

-- public.request_pilot_access()  (latest: 20270120120000_api_mfa.sql)
create or replace function public.request_pilot_access()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_at timestamptz;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.profiles
  set
    pilot_requested_at = coalesce(pilot_requested_at, now()),
    updated_at = now()
  where id = v_uid
  returning pilot_requested_at into v_at;

  return v_at;
end;
$$;

-- public.claim_google_review_sync(uuid,text)  (latest: 20270120122000_api_domain.sql)
create or replace function public.claim_google_review_sync(p_connection_id uuid, p_location_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_claim uuid := gen_random_uuid();
begin
  update public.google_connections set sync_claim = v_claim, sync_started_at = now()
  where id = p_connection_id and status = 'active' and location_name = p_location_name
    and (last_sync_at is null or last_sync_at <= now() - interval '2 minutes')
    and (sync_started_at is null or sync_started_at <= now() - interval '5 minutes');
  if not found then return null; end if;
  return v_claim;
end;
$$;

-- public.clear_replaced_google_reviews()  (latest: 20270120122000_api_domain.sql)
create or replace function public.clear_replaced_google_reviews()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  if tg_op = 'UPDATE' and new.location_name is not distinct from old.location_name then
    if new.token_ciphertext is distinct from old.token_ciphertext
       or new.connected_at is distinct from old.connected_at then
      update public.google_connections set sync_claim = null, sync_started_at = null, last_sync_at = null
      where id = new.id;
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then v_workspace := old.workspace_id;
  else v_workspace := new.workspace_id; end if;
  delete from public.alerts where workspace_id = v_workspace and kind = 'review_negative';
  delete from public.google_reviews where workspace_id = v_workspace;
  if tg_op = 'DELETE' then return old; end if;
  update public.google_connections set sync_claim = null, sync_started_at = null, last_sync_at = null
  where id = new.id;
  return new;
end;
$$;

-- public.save_google_review_reply(uuid,text,uuid,text)  (latest: 20270120122000_api_domain.sql)
create or replace function public.save_google_review_reply(
  p_connection_id uuid, p_location_name text, p_review_id uuid, p_comment text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_workspace uuid;
begin
  select workspace_id into v_workspace from public.google_connections
  where id = p_connection_id and status = 'active' and location_name = p_location_name for update;
  if not found then raise exception 'GOOGLE_CONNECTION_CHANGED' using errcode = '40001'; end if;
  if p_comment is null or length(trim(p_comment)) not between 1 and 4096 then
    raise exception 'INVALID_COMMENT' using errcode = '22023';
  end if;
  update public.google_reviews set reply_comment = p_comment, reply_updated_at = now()
  where id = p_review_id and workspace_id = v_workspace;
  if not found then raise exception 'REVIEW_NOT_FOUND' using errcode = 'P0002'; end if;
  update public.alerts set read_at = now()
  where workspace_id = v_workspace and kind = 'review_negative' and subject_id = p_review_id and read_at is null;
end;
$$;

-- public.save_google_review_sync(uuid,text,uuid,jsonb)  (latest: 20270120122000_api_domain.sql)
create or replace function public.save_google_review_sync(
  p_connection_id uuid, p_location_name text, p_claim uuid, p_reviews jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_connection public.google_connections%rowtype;
  v_new_ids text[];
  v_alert_ids uuid[];
begin
  select * into v_connection from public.google_connections
  where id = p_connection_id and status = 'active' and location_name = p_location_name
    and sync_claim = p_claim
  for update;
  if not found then raise exception 'GOOGLE_CONNECTION_CHANGED' using errcode = '40001'; end if;
  if jsonb_typeof(p_reviews) is distinct from 'array' or jsonb_array_length(p_reviews) > 200 then
    raise exception 'INVALID_REVIEWS' using errcode = '22023';
  end if;

  select coalesce(array_agg(r->>'googleReviewId'), array[]::text[]) into v_new_ids
  from jsonb_array_elements(p_reviews) r
  where (r->>'rating')::integer between 1 and 3
    and (r->>'createdAt')::timestamptz >= v_connection.connected_at
    and nullif(trim(r->>'replyComment'), '') is null
    and not exists (select 1 from public.google_reviews g
      where g.workspace_id = v_connection.workspace_id and g.google_review_id = r->>'googleReviewId');

  insert into public.google_reviews as existing (
    workspace_id, google_review_id, rating, comment, reviewer_name, created_at_google,
    updated_at_google, reply_comment, reply_updated_at, synced_at
  )
  select v_connection.workspace_id, r->>'googleReviewId', (r->>'rating')::smallint,
    r->>'comment', r->>'reviewerName', (r->>'createdAt')::timestamptz,
    (r->>'updatedAt')::timestamptz, r->>'replyComment', (r->>'replyUpdatedAt')::timestamptz,
    v_connection.sync_started_at
  from jsonb_array_elements(p_reviews) r
  on conflict (workspace_id, google_review_id) do update set
    rating = excluded.rating, comment = excluded.comment, reviewer_name = excluded.reviewer_name,
    created_at_google = excluded.created_at_google, updated_at_google = excluded.updated_at_google,
    reply_comment = case when existing.reply_updated_at >= v_connection.sync_started_at
      or existing.reply_updated_at > excluded.reply_updated_at
      then existing.reply_comment else excluded.reply_comment end,
    reply_updated_at = case when existing.reply_updated_at >= v_connection.sync_started_at
      or existing.reply_updated_at > excluded.reply_updated_at
      then existing.reply_updated_at else excluded.reply_updated_at end,
    synced_at = excluded.synced_at;

  with added as (
    insert into public.alerts (workspace_id, kind, subject_id, payload)
    select v_connection.workspace_id, 'review_negative', g.id,
      jsonb_build_object('rating', g.rating, 'reviewer', g.reviewer_name,
        'excerpt', left(g.comment, 200), 'created_at', g.created_at_google)
    from public.google_reviews g
    where g.workspace_id = v_connection.workspace_id and g.google_review_id = any(v_new_ids)
    on conflict (kind, subject_id) where read_at is null do nothing
    returning subject_id
  ) select coalesce(array_agg(subject_id), array[]::uuid[]) into v_alert_ids from added;

  update public.google_connections set last_sync_at = sync_started_at,
    last_error = null, updated_at = now(), sync_claim = null, sync_started_at = null
  where id = p_connection_id;
  return coalesce((select jsonb_agg(google_review_id) from public.google_reviews
    where id = any(v_alert_ids)), '[]'::jsonb);
end;
$$;

-- public.save_venue_location(uuid,text,precision,precision)  (latest: 20270121120000_venue_locations.sql)
create or replace function public.save_venue_location(p_workspace_id uuid, p_address text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  insert into public.venue_locations as vl (workspace_id, address, lat, lng)
  values (p_workspace_id, p_address, p_lat, p_lng)
  on conflict (workspace_id) do update
    set address = excluded.address, lat = excluded.lat, lng = excluded.lng, updated_at = now();
end;
$$;
