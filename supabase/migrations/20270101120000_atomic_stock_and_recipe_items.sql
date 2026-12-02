-- Atomic stock + recipe_items writes.
--
-- Before: restock / sale / undo read stock_levels.qty on the client, computed
-- nextQty there and wrote it back with separate UPDATEs (lost updates under
-- concurrency), and recipe items were replaced with a DELETE + INSERT pair
-- from the client (a failed insert left the recipe empty).
--
-- After: every quantity change is `qty = qty ± delta` inside one transaction
-- together with its stock_moves rows; recipe items are replaced in one
-- transaction under a row lock on the recipe.
--
-- All functions are SECURITY INVOKER: RLS (chef+ writes), the restrictive
-- billing policy on stock_moves and the stock item limit trigger still apply.
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

-- ---------------------------------------------------------------------------
-- Shared helper: apply a delta to one stock_levels row (creating it if needed).
-- Carries no privilege beyond a direct table write: it runs as the caller and
-- stock_levels RLS applies. Returns the new qty.
-- ---------------------------------------------------------------------------
create or replace function public.stock_level_apply_delta(
  p_venue_id uuid,
  p_ingredient_id uuid,
  p_qty_delta numeric,
  p_used_delta numeric default 0,
  p_min_qty numeric default null,
  p_location text default null
) returns numeric
language plpgsql security invoker set search_path = public as $fn$
declare
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_qty numeric;
begin
  -- Update first: the plan-limit trigger is BEFORE INSERT and must not fire
  -- for rows that already exist.
  update public.stock_levels
     set qty = qty + p_qty_delta,
         min_qty = coalesce(p_min_qty, min_qty),
         used_today = greatest(0,
           (case when used_on = v_today then used_today else 0 end) + p_used_delta),
         used_on = v_today
   where venue_id = p_venue_id and ingredient_id = p_ingredient_id
   returning qty into v_qty;

  if not found then
    insert into public.stock_levels as sl
      (venue_id, ingredient_id, qty, min_qty, storage_location, used_today, used_on)
    values
      (p_venue_id, p_ingredient_id, p_qty_delta, coalesce(p_min_qty, 0), p_location,
       greatest(0, p_used_delta), v_today)
    on conflict (venue_id, ingredient_id) do update
      set qty = sl.qty + excluded.qty,
          min_qty = coalesce(p_min_qty, sl.min_qty),
          used_today = greatest(0,
            (case when sl.used_on = v_today then sl.used_today else 0 end) + p_used_delta),
          used_on = v_today
    returning qty into v_qty;
  end if;

  return v_qty;
end
$fn$;

revoke all on function public.stock_level_apply_delta(uuid, uuid, numeric, numeric, numeric, text)
  from public, anon, authenticated;
grant execute on function public.stock_level_apply_delta(uuid, uuid, numeric, numeric, numeric, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Restock (dopuna): qty += line.qty, optional min, optional price update.
-- p_lines: [{ ingredient_id, qty, min_qty?, unit_cost?, location?, new_price?, price_note? }]
-- ---------------------------------------------------------------------------
create or replace function public.apply_stock_restock(
  p_venue_id uuid, p_lines jsonb
) returns void
language plpgsql security invoker set search_path = public as $fn$
declare
  line record;
begin
  if p_venue_id is null or jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 500 then
    raise exception 'Invalid restock' using errcode = '22023';
  end if;

  -- Sorted by ingredient so concurrent multi-line writes lock rows in the
  -- same order (no deadlocks).
  for line in
    select * from jsonb_to_recordset(p_lines) as entry(
      ingredient_id uuid, qty numeric, min_qty numeric, unit_cost numeric,
      location text, new_price numeric, price_note text
    ) order by ingredient_id
  loop
    if line.ingredient_id is null
       or line.qty is null or line.qty in ('NaN', 'Infinity', '-Infinity')
       or line.qty <= 0 or line.qty >= 10000000000
       or (line.min_qty is not null and (line.min_qty in ('NaN', 'Infinity', '-Infinity') or line.min_qty >= 10000000000))
       or (line.unit_cost is not null and (line.unit_cost < 0 or line.unit_cost in ('NaN', 'Infinity'))) then
      raise exception 'Invalid restock amount' using errcode = '22023';
    end if;
    if not exists (select from public.ingredients
                   where id = line.ingredient_id and venue_id = p_venue_id) then
      raise exception 'Ingredient not found' using errcode = '22023';
    end if;

    perform public.stock_level_apply_delta(
      p_venue_id, line.ingredient_id, line.qty, 0,
      case when line.min_qty is null then null else greatest(0, line.min_qty) end,
      line.location
    );

    insert into public.stock_moves(venue_id, ingredient_id, type, qty_delta, unit_cost, user_id)
    values (p_venue_id, line.ingredient_id, 'dopuna', line.qty, line.unit_cost, auth.uid());

    if line.new_price is not null then
      perform public.restock_ingredient(line.ingredient_id, line.new_price, line.price_note);
    end if;
  end loop;
end
$fn$;

revoke all on function public.apply_stock_restock(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.apply_stock_restock(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Sale (prodaja): qty -= line.qty, used_today += line.qty. Returns sale id.
-- p_lines: [{ ingredient_id, qty, unit_cost? }]
-- Raises 'negative' (P0001) when stock would drop below zero and
-- p_allow_negative is false; the whole sale is rolled back.
-- ---------------------------------------------------------------------------
create or replace function public.apply_stock_sale(
  p_venue_id uuid, p_lines jsonb, p_allow_negative boolean default false
) returns uuid
language plpgsql security invoker set search_path = public as $fn$
declare
  v_sale_id uuid := gen_random_uuid();
  line record;
  v_qty numeric;
begin
  if p_venue_id is null or jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 500 then
    raise exception 'Invalid sale' using errcode = '22023';
  end if;

  for line in
    select * from jsonb_to_recordset(p_lines) as entry(
      ingredient_id uuid, qty numeric, unit_cost numeric
    ) order by ingredient_id
  loop
    if line.ingredient_id is null
       or line.qty is null or line.qty in ('NaN', 'Infinity', '-Infinity')
       or line.qty <= 0 or line.qty >= 10000000000
       or (line.unit_cost is not null and (line.unit_cost < 0 or line.unit_cost in ('NaN', 'Infinity'))) then
      raise exception 'Invalid sale amount' using errcode = '22023';
    end if;
    if not exists (select from public.ingredients
                   where id = line.ingredient_id and venue_id = p_venue_id) then
      raise exception 'Ingredient not found' using errcode = '22023';
    end if;

    v_qty := public.stock_level_apply_delta(
      p_venue_id, line.ingredient_id, -line.qty, line.qty);
    if v_qty < 0 and not coalesce(p_allow_negative, false) then
      raise exception 'negative' using errcode = 'P0001';
    end if;

    insert into public.stock_moves(venue_id, ingredient_id, type, qty_delta, unit_cost, sale_id, user_id)
    values (p_venue_id, line.ingredient_id, 'prodaja', -line.qty, line.unit_cost, v_sale_id, auth.uid());
  end loop;

  return v_sale_id;
end
$fn$;

revoke all on function public.apply_stock_sale(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.apply_stock_sale(uuid, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Undo sale: claims the live moves (undone = true) and restores stock in the
-- same transaction. A second, concurrent undo claims nothing and is a no-op.
-- ---------------------------------------------------------------------------
create or replace function public.undo_stock_sale(
  p_venue_id uuid, p_sale_id uuid
) returns void
language plpgsql security invoker set search_path = public as $fn$
declare
  v_claimed jsonb;
  move record;
begin
  if p_venue_id is null or p_sale_id is null then
    raise exception 'Invalid undo' using errcode = '22023';
  end if;

  with claimed as (
    update public.stock_moves
       set undone = true
     where venue_id = p_venue_id
       and sale_id = p_sale_id
       and type = 'prodaja'
       and not undone
    returning ingredient_id, qty_delta
  )
  select coalesce(jsonb_agg(jsonb_build_object('ingredient_id', s.ingredient_id, 'restore', s.restore)), '[]'::jsonb)
    into v_claimed
    from (select c.ingredient_id, sum(abs(c.qty_delta)) as restore
            from claimed c group by c.ingredient_id) s;

  for move in
    select * from jsonb_to_recordset(v_claimed) as entry(ingredient_id uuid, restore numeric)
     order by ingredient_id
  loop
    perform public.stock_level_apply_delta(
      p_venue_id, move.ingredient_id, move.restore, -move.restore);
  end loop;
end
$fn$;

revoke all on function public.undo_stock_sale(uuid, uuid) from public, anon, authenticated;
grant execute on function public.undo_stock_sale(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Replace all recipe_items of a recipe in one transaction.
-- p_items: [{ ingredient_id, quantity }]. Returns the inserted rows.
-- The recipe row lock serializes concurrent saves (last writer wins instead
-- of a unique violation or a half-written recipe).
-- ---------------------------------------------------------------------------
create or replace function public.replace_recipe_items(
  p_recipe_id uuid, p_items jsonb
) returns table (id uuid, ingredient_id uuid, quantity numeric)
language plpgsql security invoker set search_path = public as $fn$
#variable_conflict use_column
begin
  if p_recipe_id is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'Invalid recipe items' using errcode = '22023';
  end if;

  perform 1 from public.recipes r where r.id = p_recipe_id for update;
  if not found then
    raise exception 'Recipe not found' using errcode = 'P0002';
  end if;

  delete from public.recipe_items ri where ri.recipe_id = p_recipe_id;

  return query
  with inserted as (
    insert into public.recipe_items as ri (recipe_id, ingredient_id, quantity)
    select p_recipe_id, entry.ingredient_id, entry.quantity
      from jsonb_to_recordset(p_items) as entry(ingredient_id uuid, quantity numeric)
    returning ri.id, ri.ingredient_id, ri.quantity
  )
  select inserted.id, inserted.ingredient_id, inserted.quantity::numeric from inserted;
end
$fn$;

revoke all on function public.replace_recipe_items(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_recipe_items(uuid, jsonb) to authenticated;

$migration_sql$;
end
$apply_migration$;
