-- =============================================================================
-- Stolovi (korak 5): lokacija lokala na mapi
-- =============================================================================
-- * venue_locations: adresa i koordinate koje vlasnik postavlja u Rezervacije → Lokacija.
-- * Javni pregled lokala vraća i lokaciju, da gost prvo vidi gde je lokal.

create table if not exists public.venue_locations (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  address text not null
    constraint venue_locations_address_length check (length(address) between 1 and 200),
  lat double precision not null
    constraint venue_locations_lat_range check (lat between -90 and 90),
  lng double precision not null
    constraint venue_locations_lng_range check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

alter table public.venue_locations enable row level security;

revoke all on table public.venue_locations from anon, authenticated;
grant select on table public.venue_locations to authenticated;

drop policy if exists venue_locations_select_member on public.venue_locations;
create policy venue_locations_select_member
  on public.venue_locations
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

create or replace function public.save_venue_location(p_workspace_id uuid, p_address text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = public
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

revoke all on function public.save_venue_location(uuid, text, double precision, double precision) from public, anon;
grant execute on function public.save_venue_location(uuid, text, double precision, double precision) to authenticated;

-- ---------------------------------------------------------------------------
-- Javni pregled lokala: isto kao u 20270119120000 + 'location'
-- ---------------------------------------------------------------------------
create or replace function public.public_reservation_venue(p_workspace_id uuid, p_at timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with slot as (
    select tstzrange(
      coalesce(p_at, now()),
      coalesce(p_at, now()) + make_interval(mins => coalesce((select reservation_minutes from public.floor_plans where workspace_id = p_workspace_id), 120))
    ) as r
  )
  select jsonb_build_object(
    'id', w.id,
    'name', w.name,
    'width', coalesce(fp.width, 1000),
    'height', coalesce(fp.height, 600),
    'items', coalesce(fp.items, '[]'::jsonb),
    'reservation_minutes', coalesce(fp.reservation_minutes, 120),
    'menu', coalesce(vm.items, '[]'::jsonb),
    'location', case when vl.workspace_id is null then null
      else jsonb_build_object('address', vl.address, 'lat', vl.lat, 'lng', vl.lng) end,
    'rating', (select coalesce(round(avg(rating)::numeric, 1), 0) from public.google_reviews where workspace_id = w.id and rating is not null),
    'rating_count', (select count(rating) from public.google_reviews where workspace_id = w.id),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'shape', f.shape, 'seats', f.seats,
        'x', f.x, 'y', f.y, 'rotation', f.rotation, 'zone', f.zone,
        'status', case
          when not f.available then 'unavailable'
          when exists (
            select 1 from public.table_reservations tr, slot
            where tr.table_id = f.id and tr.status = 'confirmed' and tstzrange(tr.starts_at, tr.ends_at) && slot.r
          ) then 'reserved'
          when exists (
            select 1 from public.table_reservations tr, slot
            where tr.table_id = f.id and tr.status = 'pending' and tstzrange(tr.starts_at, tr.ends_at) && slot.r
          ) then 'pending'
          else 'free'
        end
      ) order by f.created_at)
      from public.floor_tables f where f.workspace_id = w.id
    ), '[]'::jsonb)
  )
  from public.workspaces w
  left join public.floor_plans fp on fp.workspace_id = w.id
  left join public.venue_menus vm on vm.workspace_id = w.id
  left join public.venue_locations vl on vl.workspace_id = w.id
  where w.id = p_workspace_id
    and tenant_private.workspace_has_feature(w.id, 'tableReservations');
$$;

revoke all on function public.public_reservation_venue(uuid, timestamptz) from public;
grant execute on function public.public_reservation_venue(uuid, timestamptz) to anon, authenticated;
