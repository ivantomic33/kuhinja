-- Skladište: isti sastojak na više mesta (npr. kulen 5 kg u frižideru + 3 kg u magacinu).
-- stock_levels ostaje jedan red po sastojku (ukupno stanje), pa prodaja, uvoz iz kase,
-- otpis, inventura i upozorenja rade kao i do sada. stock_level_locations čuva raspodelu
-- po mestima; trigger je održava tako da zbir uvek odgovara stock_levels.qty.

create table public.stock_level_locations (
  id uuid primary key default gen_random_uuid(),
  stock_level_id uuid not null references public.stock_levels(id) on delete cascade,
  location text check (location is null or location in ('frizider', 'magacin', 'zamrzivac')),
  qty numeric not null default 0,
  updated_at timestamptz not null default now(),
  constraint stock_level_locations_unique unique nulls not distinct (stock_level_id, location)
);

alter table public.stock_level_locations enable row level security;

-- Visibility follows stock_levels RLS (membership + MFA) through the subquery.
create policy stock_level_locations_select_member on public.stock_level_locations
  for select to authenticated
  using (exists (select 1 from public.stock_levels s where s.id = stock_level_id));

revoke all on public.stock_level_locations from anon, authenticated;
grant select on public.stock_level_locations to authenticated;

-- Keeps the per-location split in sync with stock_levels.qty.
-- Hint (transaction-local): 'fudcost.stock_location' = 'frizider'|'magacin'|'zamrzivac'|'none'
-- picks the bucket for a restock; without it new stock goes to storage_location.
-- Usage drains frižider → bez mesta → magacin → zamrzivač; leftovers (legacy rows,
-- negative stock) reconcile into storage_location.
create or replace function public.stock_level_sync_locations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hint text := nullif(current_setting('fudcost.stock_location', true), '');
  v_target text;
  v_left numeric;
  v_take numeric;
  v_sum numeric;
  b record;
begin
  -- Same qty, new storage_location: "premesti sve" into the chosen place.
  if tg_op = 'UPDATE' and new.qty = old.qty then
    if new.storage_location is distinct from old.storage_location then
      delete from public.stock_level_locations where stock_level_id = new.id;
      if new.qty <> 0 then
        insert into public.stock_level_locations (stock_level_id, location, qty)
        values (new.id, new.storage_location, new.qty);
      end if;
    end if;
    return null;
  end if;

  v_left := new.qty - case when tg_op = 'UPDATE' then old.qty else 0 end;
  v_target := case when v_hint = 'none' then null when v_hint is not null then v_hint else new.storage_location end;

  if v_left > 0 then
    insert into public.stock_level_locations as l (stock_level_id, location, qty)
    values (new.id, v_target, v_left)
    on conflict on constraint stock_level_locations_unique
      do update set qty = l.qty + excluded.qty, updated_at = now();
  elsif v_left < 0 then
    v_left := -v_left;
    for b in
      select l.id, l.qty from public.stock_level_locations l
       where l.stock_level_id = new.id and l.qty > 0
       order by (v_hint is not null and l.location is not distinct from v_target) desc,
                case when l.location = 'frizider' then 0 when l.location is null then 1
                     when l.location = 'magacin' then 2 else 3 end
       for update
    loop
      exit when v_left <= 0;
      v_take := least(b.qty, v_left);
      update public.stock_level_locations set qty = qty - v_take, updated_at = now() where id = b.id;
      v_left := v_left - v_take;
    end loop;
  end if;

  select coalesce(sum(qty), 0) into v_sum
    from public.stock_level_locations where stock_level_id = new.id;
  if v_sum <> new.qty then
    insert into public.stock_level_locations as l (stock_level_id, location, qty)
    values (new.id, new.storage_location, new.qty - v_sum)
    on conflict on constraint stock_level_locations_unique
      do update set qty = l.qty + excluded.qty, updated_at = now();
  end if;

  delete from public.stock_level_locations where stock_level_id = new.id and qty = 0;
  return null;
end
$$;

revoke all on function public.stock_level_sync_locations() from public, anon, authenticated;

create trigger stock_levels_sync_locations
  after insert or update of qty, storage_location on public.stock_levels
  for each row execute function public.stock_level_sync_locations();

-- Backfill: everything that exists today sits at its current storage_location.
insert into public.stock_level_locations (stock_level_id, location, qty)
select id, storage_location, qty from public.stock_levels where qty <> 0;

-- Restock: p_location now targets a bucket ('none' = Bez mesta) and only fills
-- storage_location when the row had none, so the primary place stays put.
create or replace function public.stock_level_apply_delta(
  p_venue_id uuid,
  p_ingredient_id uuid,
  p_qty_delta numeric,
  p_used_delta numeric default 0,
  p_min_qty numeric default null,
  p_location text default null
)
returns numeric
language plpgsql
set search_path to 'public'
as $function$
declare
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_store text := nullif(p_location, 'none');
  v_qty numeric;
begin
  perform set_config('fudcost.stock_location', coalesce(p_location, ''), true);

  update public.stock_levels
     set qty = qty + p_qty_delta,
         min_qty = coalesce(p_min_qty, min_qty),
         storage_location = coalesce(storage_location, v_store),
         used_today = greatest(0,
           (case when used_on = v_today then used_today else 0 end) + p_used_delta),
         used_on = v_today
   where venue_id = p_venue_id and ingredient_id = p_ingredient_id
   returning qty into v_qty;

  if not found then
    insert into public.stock_levels as sl
      (venue_id, ingredient_id, qty, min_qty, storage_location, used_today, used_on)
    values
      (p_venue_id, p_ingredient_id, p_qty_delta, coalesce(p_min_qty, 0), v_store,
       greatest(0, p_used_delta), v_today)
    on conflict (venue_id, ingredient_id) do update
      set qty = sl.qty + excluded.qty,
          min_qty = coalesce(p_min_qty, sl.min_qty),
          storage_location = coalesce(sl.storage_location, v_store),
          used_today = greatest(0,
            (case when sl.used_on = v_today then sl.used_today else 0 end) + p_used_delta),
          used_on = v_today
    returning qty into v_qty;
  end if;

  perform set_config('fudcost.stock_location', '', true);
  return v_qty;
end
$function$;
