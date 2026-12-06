-- =============================================================================
-- Stolovi (korak 4): rezervacije sa terminom, brojem gostiju i potvrdom vlasnika
-- =============================================================================
-- * table_reservations dobija starts_at / ends_at / guests.
-- * Statusi: pending (čeka potvrdu) → confirmed | rejected; pending|confirmed → done | cancelled.
-- * Umesto "jedna aktivna rezervacija po stolu" — exclusion constraint: isti sto
--   ne može imati dve pending/confirmed rezervacije u terminima koji se preklapaju.
-- * floor_plans.reservation_minutes: koliko traje jedna rezervacija (60–240 min).
-- * Javni pregled vraća status stola za traženi termin.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Trajanje rezervacije po lokalu
-- ---------------------------------------------------------------------------
alter table public.floor_plans
  add column if not exists reservation_minutes smallint not null default 120
    constraint floor_plans_reservation_minutes_range check (reservation_minutes between 60 and 240);

create or replace function public.set_reservation_minutes(p_workspace_id uuid, p_minutes integer)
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
  insert into public.floor_plans as fp (workspace_id, reservation_minutes)
  values (p_workspace_id, p_minutes)
  on conflict (workspace_id) do update set reservation_minutes = excluded.reservation_minutes, updated_at = now();
end;
$$;

revoke all on function public.set_reservation_minutes(uuid, integer) from public, anon;
grant execute on function public.set_reservation_minutes(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- table_reservations: termin, gosti, novi statusi
-- ---------------------------------------------------------------------------
drop index if exists public.table_reservations_one_active;

alter table public.table_reservations
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists guests smallint;

-- Stare rezervacije nisu imale termin: termin = trenutak upisa, 120 min.
update public.table_reservations
set starts_at = created_at, ends_at = created_at + interval '120 minutes'
where starts_at is null;

alter table public.table_reservations
  alter column starts_at set not null,
  alter column ends_at set not null,
  drop constraint if exists table_reservations_status_check;

update public.table_reservations set status = 'confirmed' where status = 'active';

alter table public.table_reservations
  alter column status set default 'pending',
  add constraint table_reservations_status_check
    check (status in ('pending', 'confirmed', 'rejected', 'done', 'cancelled')),
  add constraint table_reservations_guests_range check (guests is null or guests between 1 and 50),
  add constraint table_reservations_slot_order check (ends_at > starts_at),
  add constraint table_reservations_no_overlap
    exclude using gist (table_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending', 'confirmed'));

create index if not exists table_reservations_workspace_starts
  on public.table_reservations (workspace_id, starts_at desc);

-- ---------------------------------------------------------------------------
-- Vlasnik/menadžer menja status
-- ---------------------------------------------------------------------------
create or replace function public.set_table_reservation_status(p_reservation_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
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

-- ---------------------------------------------------------------------------
-- Gost rezerviše sto za termin (samo service_role, posle rate limita)
-- ---------------------------------------------------------------------------
drop function if exists public.create_table_reservation(uuid, text, text, text);

create or replace function public.create_table_reservation(
  p_table_id uuid,
  p_email text,
  p_phone text,
  p_note text,
  p_starts_at timestamptz,
  p_guests integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table public.floor_tables%rowtype;
  v_minutes integer;
  v_id uuid;
begin
  select * into v_table from public.floor_tables where id = p_table_id;
  if v_table.id is null or not tenant_private.workspace_has_feature(v_table.workspace_id, 'tableReservations') then
    raise exception 'TABLE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not v_table.available then
    raise exception 'TABLE_TAKEN' using errcode = 'P0001';
  end if;
  if p_starts_at is null or p_starts_at < now() or p_starts_at > now() + interval '90 days' then
    raise exception 'INVALID_TIME' using errcode = '22023';
  end if;
  if p_guests is null or p_guests < 1 or p_guests > v_table.seats then
    raise exception 'TOO_MANY_GUESTS' using errcode = '22023';
  end if;

  select coalesce((select reservation_minutes from public.floor_plans where workspace_id = v_table.workspace_id), 120)
  into v_minutes;

  begin
    insert into public.table_reservations (workspace_id, table_id, table_name, email, phone, note, starts_at, ends_at, guests)
    values (
      v_table.workspace_id, v_table.id, v_table.name, trim(p_email), trim(p_phone),
      nullif(trim(coalesce(p_note, '')), ''),
      p_starts_at, p_starts_at + make_interval(mins => v_minutes), p_guests
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'TABLE_TAKEN' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'id', v_id,
    'workspace_id', v_table.workspace_id,
    'workspace_name', (select name from public.workspaces where id = v_table.workspace_id),
    'table_name', v_table.name,
    'seats', v_table.seats
  );
end;
$$;

revoke all on function public.create_table_reservation(uuid, text, text, text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.create_table_reservation(uuid, text, text, text, timestamptz, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Javni pregled jednog lokala: statusi stolova za termin [p_at, p_at + trajanje)
-- ---------------------------------------------------------------------------
drop function if exists public.public_reservation_venue(uuid);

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
  where w.id = p_workspace_id
    and tenant_private.workspace_has_feature(w.id, 'tableReservations');
$$;

revoke all on function public.public_reservation_venue(uuid, timestamptz) from public;
grant execute on function public.public_reservation_venue(uuid, timestamptz) to anon, authenticated;
