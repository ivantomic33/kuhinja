-- =============================================================================
-- Phase 11: POS import persistence (mappings, imports, recipe_sales, RPCs)
-- =============================================================================

-- Normalize POS article names the same way as the client matcher (approx).
create or replace function public.normalize_pos_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    trim(both ' ' from regexp_replace(
      lower(
        translate(
          coalesce(p_name, ''),
          'ÁÀÂÄÃÅáàâäãåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖÕóòôöõÚÙÛÜúùûüÝýÿČĆĐŠŽčćđšžÑñÐð',
          'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuYyyCCDSZccdszNnDd'
        )
      ),
      '[^a-z0-9]+',
      ' ',
      'g'
    )),
    ''
  );
$$;

revoke all on function public.normalize_pos_name(text) from public;
grant execute on function public.normalize_pos_name(text) to authenticated;

-- ---------------------------------------------------------------------------
-- pos_item_mappings
-- ---------------------------------------------------------------------------
create table if not exists public.pos_item_mappings (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  pos_name text not null
    constraint pos_item_mappings_pos_name_length check (
      length(trim(pos_name)) between 1 and 200
    ),
  pos_name_norm text not null
    constraint pos_item_mappings_pos_name_norm_length check (
      length(pos_name_norm) between 1 and 200
    ),
  action text not null
    constraint pos_item_mappings_action_check check (action in ('recipe', 'skip')),
  recipe_id uuid references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pos_item_mappings_venue_norm_unique unique (venue_id, pos_name_norm),
  constraint pos_item_mappings_action_recipe_check check (
    (action = 'recipe' and recipe_id is not null)
    or (action = 'skip' and recipe_id is null)
  )
);

create index if not exists pos_item_mappings_workspace_id_idx
  on public.pos_item_mappings (workspace_id);

create index if not exists pos_item_mappings_recipe_id_idx
  on public.pos_item_mappings (recipe_id)
  where recipe_id is not null;

drop trigger if exists pos_item_mappings_set_updated_at on public.pos_item_mappings;
create trigger pos_item_mappings_set_updated_at
  before update on public.pos_item_mappings
  for each row
  execute function public.set_updated_at();

drop trigger if exists pos_item_mappings_set_workspace on public.pos_item_mappings;
create trigger pos_item_mappings_set_workspace
  before insert on public.pos_item_mappings
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.pos_item_mappings enable row level security;
alter table public.pos_item_mappings force row level security;

revoke all on table public.pos_item_mappings from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_item_mappings to authenticated;

drop policy if exists pos_item_mappings_select_member on public.pos_item_mappings;
create policy pos_item_mappings_select_member
  on public.pos_item_mappings
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_insert_member on public.pos_item_mappings;
create policy pos_item_mappings_insert_member
  on public.pos_item_mappings
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_update_member on public.pos_item_mappings;
create policy pos_item_mappings_update_member
  on public.pos_item_mappings
  for update to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  )
  with check (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_delete_member on public.pos_item_mappings;
create policy pos_item_mappings_delete_member
  on public.pos_item_mappings
  for delete to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

-- ---------------------------------------------------------------------------
-- pos_imports
-- ---------------------------------------------------------------------------
create table if not exists public.pos_imports (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  sale_id uuid not null,
  sale_date date not null,
  file_name text not null
    constraint pos_imports_file_name_length check (
      length(trim(file_name)) between 1 and 260
    ),
  file_sha256 text not null
    constraint pos_imports_file_sha256_format check (file_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'applied'
    constraint pos_imports_status_check check (status in ('applied', 'undone')),
  line_count integer not null default 0
    constraint pos_imports_line_count_nonnegative check (line_count >= 0),
  portion_count numeric(14, 4) not null default 0
    constraint pos_imports_portion_count_nonnegative check (portion_count >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  constraint pos_imports_sale_id_unique unique (sale_id)
);

create unique index if not exists pos_imports_applied_sha_uidx
  on public.pos_imports (venue_id, file_sha256)
  where status = 'applied';

create index if not exists pos_imports_workspace_created_idx
  on public.pos_imports (workspace_id, created_at desc);

create index if not exists pos_imports_venue_created_idx
  on public.pos_imports (venue_id, created_at desc);

drop trigger if exists pos_imports_set_workspace on public.pos_imports;
create trigger pos_imports_set_workspace
  before insert on public.pos_imports
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.pos_imports enable row level security;
alter table public.pos_imports force row level security;

revoke all on table public.pos_imports from public, anon, authenticated;
grant select on table public.pos_imports to authenticated;
-- Mutations go through security definer RPCs only.

drop policy if exists pos_imports_select_member on public.pos_imports;
create policy pos_imports_select_member
  on public.pos_imports
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

-- ---------------------------------------------------------------------------
-- recipe_sales
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_sales (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  recipe_id uuid not null references public.recipes (id) on delete restrict,
  sale_id uuid not null,
  import_id uuid references public.pos_imports (id) on delete set null,
  sale_date date not null,
  portions numeric(14, 4) not null
    constraint recipe_sales_portions_positive check (portions > 0),
  price numeric(14, 2) not null default 0
    constraint recipe_sales_price_nonnegative check (price >= 0),
  pos_name text
    constraint recipe_sales_pos_name_length check (
      pos_name is null or length(trim(pos_name)) between 1 and 200
    ),
  undone boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists recipe_sales_venue_sale_date_idx
  on public.recipe_sales (venue_id, sale_date);

create index if not exists recipe_sales_workspace_sale_date_idx
  on public.recipe_sales (workspace_id, sale_date);

create index if not exists recipe_sales_sale_id_idx
  on public.recipe_sales (sale_id);

create index if not exists recipe_sales_import_id_idx
  on public.recipe_sales (import_id)
  where import_id is not null;

drop trigger if exists recipe_sales_set_workspace on public.recipe_sales;
create trigger recipe_sales_set_workspace
  before insert on public.recipe_sales
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.recipe_sales enable row level security;
alter table public.recipe_sales force row level security;

revoke all on table public.recipe_sales from public, anon, authenticated;
grant select on table public.recipe_sales to authenticated;
-- Mutations go through security definer RPCs only.

drop policy if exists recipe_sales_select_member on public.recipe_sales;
create policy recipe_sales_select_member
  on public.recipe_sales
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and (
      public.workspace_has_feature(workspace_id, 'pos_import')
      or public.workspace_has_feature(workspace_id, 'accounting_norms')
    )
  );

-- ---------------------------------------------------------------------------
-- apply_pos_import
-- Client may send recipe_id + portions + pos_name. Ingredient qty is always
-- derived from recipe_items on the server.
-- ---------------------------------------------------------------------------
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

  if not public.is_member(v_workspace, 'cook') then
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

revoke all on function public.apply_pos_import(uuid, date, text, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_pos_import(uuid, date, text, text, jsonb, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- undo_pos_import — restore stock like undoSale(), flag rows undone
-- ---------------------------------------------------------------------------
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

  if not public.is_member(v_import.workspace_id, 'cook') then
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

revoke all on function public.undo_pos_import(uuid) from public, anon, authenticated;
grant execute on function public.undo_pos_import(uuid) to authenticated;

-- Realtime: stock_levels already published; keep that as the live stock feed.
-- pos_imports is read via query refresh after apply/undo.
