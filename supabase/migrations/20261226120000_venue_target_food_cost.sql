-- =============================================================================
-- Tabla: per-venue target food cost band + manual sales in recipe_sales
-- Decisions (Ivan, 30.11.2026):
--   * target is a min–max range per venue, default 28–32 % (of net price)
--   * "Unesi prodaju" also writes recipe_sales (same sale_id, Belgrade today,
--     price = recipes.selling_price_net)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- venues.target_food_cost_min_pct / target_food_cost_max_pct
-- ---------------------------------------------------------------------------
alter table public.venues
  add column if not exists target_food_cost_min_pct numeric(5, 2) not null default 28,
  add column if not exists target_food_cost_max_pct numeric(5, 2) not null default 32;

alter table public.venues
  drop constraint if exists venues_target_food_cost_range_check;

alter table public.venues
  add constraint venues_target_food_cost_range_check
  check (
    target_food_cost_min_pct > 0
    and target_food_cost_max_pct <= 100
    and target_food_cost_min_pct < target_food_cost_max_pct
  );

comment on column public.venues.target_food_cost_min_pct is
  'Lower bound of the venue target food cost band (% of net selling price).';
comment on column public.venues.target_food_cost_max_pct is
  'Upper bound of the venue target food cost band (% of net selling price). Above = over target.';

-- Column grant: keep name, add the two target columns. Never owner_id / workspace_id.
-- RLS policy venues_update_manager (is_member(workspace_id, 'manager')) is unchanged.
revoke update on public.venues from public, anon, authenticated;
grant update (name, target_food_cost_min_pct, target_food_cost_max_pct)
  on public.venues to authenticated;

-- ---------------------------------------------------------------------------
-- recipe_sales: one manual row per (sale_id, recipe_id).
-- Manual rows are the only ones with import_id null AND pos_name null:
-- pos_import_sale always writes import_id + a non-null pos_name, and if a
-- pos_imports row is deleted (import_id -> null) pos_name stays set, so POS
-- rows never fall under this index. Before this migration no manual rows exist.
-- ---------------------------------------------------------------------------
create unique index if not exists recipe_sales_manual_sale_recipe_uidx
  on public.recipe_sales (sale_id, recipe_id)
  where import_id is null and pos_name is null;

-- ---------------------------------------------------------------------------
-- record_manual_sale — mirror a "Unesi prodaju" stock sale into recipe_sales.
--
-- Permission matches the stock sale itself: stock_moves insert needs
-- is_member(workspace, 'chef') (policy stock_moves_insert_chef), so cooks
-- cannot record stock sales today and cannot record recipe_sales either.
--
-- The stock sale must be the caller's own fresh manual sale:
--   * stock_moves type 'prodaja', same venue + sale_id, not undone
--   * not a POS import (reason is distinct from 'pos_import', no pos_imports row)
--   * created within the last 15 minutes
--   * no move of the sale belongs to another user (user_id is only stored on
--     plans with stockMoveAudit; when it is null we cannot prove ownership —
--     see the residual-risk note in the report)
-- Price is always read on the server from recipes.selling_price_net.
-- Idempotent per sale_id (advisory lock + venue-scoped exists + unique index).
-- ---------------------------------------------------------------------------
create or replace function public.record_manual_sale(
  p_venue_id uuid,
  p_sale_id uuid,
  p_lines jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_line jsonb;
  v_recipe_text text;
  v_portions numeric;
  v_total numeric := 0;
  v_recipes uuid[] := '{}';
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_sale_id is null then
    raise exception 'VENUE_AND_SALE_REQUIRED' using errcode = '22023';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  -- Ordered validation: each check runs only after the previous one passed,
  -- so casts never see the wrong JSON type.
  for v_line in select e from jsonb_array_elements(p_lines) e loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    v_recipe_text := v_line->>'recipe_id';
    if v_recipe_text is null
       or v_recipe_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    if coalesce(jsonb_typeof(v_line->'portions'), '') <> 'number' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    -- Round like recipe_sales.portions numeric(14,4) before range checks, so a
    -- tiny value cannot pass '> 0' and then fail the table check on insert.
    v_portions := round((v_line->>'portions')::numeric, 4);
    if v_portions <= 0 or v_portions > 10000 then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    if v_recipe_text::uuid = any (v_recipes) then
      raise exception 'DUPLICATE_RECIPE' using errcode = '22023';
    end if;
    v_recipes := v_recipes || v_recipe_text::uuid;
    v_total := v_total + v_portions;
  end loop;

  if v_total > 10000 then
    raise exception 'INVALID_LINES' using errcode = '22023';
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

  -- Serialize concurrent calls for the same sale (released at commit).
  perform pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));

  if not exists (
    select 1
    from public.stock_moves m
    where m.venue_id = p_venue_id
      and m.sale_id = p_sale_id
      and m.type = 'prodaja'
      and not m.undone
      and m.reason is distinct from 'pos_import'
      and m.created_at > now() - interval '15 minutes'
      and (m.user_id is null or m.user_id = v_uid)
  )
  or exists (
    select 1
    from public.stock_moves m
    where m.sale_id = p_sale_id
      and (
        m.venue_id <> p_venue_id
        or m.reason is not distinct from 'pos_import'
        or (m.user_id is not null and m.user_id <> v_uid)
      )
  )
  or exists (select 1 from public.pos_imports pi where pi.sale_id = p_sale_id) then
    raise exception 'SALE_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Idempotent: a sale is mirrored once.
  if exists (
    select 1 from public.recipe_sales rs
    where rs.venue_id = p_venue_id and rs.sale_id = p_sale_id
  ) then
    return 0;
  end if;

  insert into public.recipe_sales (
    venue_id, workspace_id, recipe_id, sale_id, import_id,
    sale_date, portions, price, pos_name, undone
  )
  select
    p_venue_id,
    v_workspace,
    r.id,
    p_sale_id,
    null,
    v_today,
    round((e->>'portions')::numeric, 4),
    greatest(coalesce(r.selling_price_net, 0), 0),
    null,
    false
  from jsonb_array_elements(p_lines) e
  join public.recipes r
    on r.id = (e->>'recipe_id')::uuid
   and r.venue_id = p_venue_id
  on conflict (sale_id, recipe_id) where import_id is null and pos_name is null
  do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.record_manual_sale(uuid, uuid, jsonb) from public, anon;
grant execute on function public.record_manual_sale(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- undo_manual_sale — keep recipe_sales consistent with undoSale().
-- Same role as undoing the stock sale (stock_moves update needs 'chef'), and
-- only after the stock sale itself is undone, so recipe_sales can never be
-- hidden while the stock deduction is still live. UI order: undoSale() first,
-- then this. Only touches manual rows; POS imports keep their own undo.
-- ---------------------------------------------------------------------------
create or replace function public.undo_manual_sale(
  p_venue_id uuid,
  p_sale_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_sale_id is null then
    raise exception 'VENUE_AND_SALE_REQUIRED' using errcode = '22023';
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

  perform pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));

  if exists (
    select 1
    from public.stock_moves m
    where m.venue_id = p_venue_id
      and m.sale_id = p_sale_id
      and m.type = 'prodaja'
      and not m.undone
  ) then
    raise exception 'SALE_NOT_UNDONE' using errcode = '55000';
  end if;

  update public.recipe_sales rs
  set undone = true
  where rs.venue_id = p_venue_id
    and rs.sale_id = p_sale_id
    and rs.import_id is null
    and rs.pos_name is null
    and not rs.undone;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.undo_manual_sale(uuid, uuid) from public, anon;
grant execute on function public.undo_manual_sale(uuid, uuid) to authenticated;
