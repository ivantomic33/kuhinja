-- =============================================================================
-- Dopuna stanja: izabrano mesto (frižider / magacin / zamrzivač) se čuva i kad
-- sastojak već ima stanje. null = zadrži postojeće mesto (prodaja, undo).
-- =============================================================================

create or replace function public.stock_level_apply_delta(
  p_venue_id uuid, p_ingredient_id uuid, p_qty_delta numeric,
  p_used_delta numeric default 0, p_min_qty numeric default null, p_location text default null
)
returns numeric
language plpgsql
set search_path to 'public'
as $function$
declare
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_qty numeric;
begin
  -- Update first: the plan-limit trigger is BEFORE INSERT and must not fire
  -- for rows that already exist.
  update public.stock_levels
     set qty = qty + p_qty_delta,
         min_qty = coalesce(p_min_qty, min_qty),
         storage_location = coalesce(p_location, storage_location),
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
          storage_location = coalesce(p_location, sl.storage_location),
          used_today = greatest(0,
            (case when sl.used_on = v_today then sl.used_today else 0 end) + p_used_delta),
          used_on = v_today
    returning qty into v_qty;
  end if;

  return v_qty;
end
$function$;
