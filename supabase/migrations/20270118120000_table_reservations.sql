-- =============================================================================
-- Stolovi (korak 3): meni za javnu stranu, rezervacije stolova, javni pregled
-- =============================================================================
-- * venue_menus: jela i cene koje vlasnik prikazuje gostima (jedan red po lokalu).
-- * floor_tables.available: vlasnik označi sto kao "nije slobodan".
-- * table_reservations: email, telefon, napomena gosta. Najviše jedna aktivna
--   rezervacija po stolu (unique index), pa dve istovremene ne prolaze.
-- * Javni pregled (anon): lista lokala i jedan lokal sa statusima stolova —
--   samo zauzetost, nikad podaci drugih gostiju.
-- * Upis rezervacije samo kroz server (service_role), posle rate limita.
-- * Sve javno i svaki upis traži Pro+ (feature 'tableReservations').

-- ---------------------------------------------------------------------------
-- Sto: "nije slobodan"
-- ---------------------------------------------------------------------------
alter table public.floor_tables
  add column if not exists available boolean not null default true;

create or replace function public.set_floor_table_available(p_table_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = public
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

revoke all on function public.set_floor_table_available(uuid, boolean) from public, anon;
grant execute on function public.set_floor_table_available(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- venue_menus
-- ---------------------------------------------------------------------------
create table if not exists public.venue_menus (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  -- [{name, price}]  (cena u dinarima)
  items jsonb not null default '[]'::jsonb
    constraint venue_menus_items_array check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.venue_menus enable row level security;

revoke all on table public.venue_menus from anon, authenticated;
grant select on table public.venue_menus to authenticated;

drop policy if exists venue_menus_select_member on public.venue_menus;
create policy venue_menus_select_member
  on public.venue_menus
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

create or replace function public.save_venue_menu(p_workspace_id uuid, p_items jsonb)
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

  insert into public.venue_menus as vm (workspace_id, items)
  values (p_workspace_id, coalesce(p_items, '[]'::jsonb))
  on conflict (workspace_id) do update set items = excluded.items, updated_at = now();
end;
$$;

revoke all on function public.save_venue_menu(uuid, jsonb) from public, anon;
grant execute on function public.save_venue_menu(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- table_reservations
-- ---------------------------------------------------------------------------
create table if not exists public.table_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Brisanje stola iz rasporeda ne briše istoriju rezervacija.
  table_id uuid references public.floor_tables (id) on delete set null,
  table_name text not null,
  email text not null
    constraint table_reservations_email_check check (length(email) between 3 and 254 and email like '%_@_%'),
  phone text not null
    constraint table_reservations_phone_check check (length(phone) between 6 and 30),
  note text
    constraint table_reservations_note_length check (note is null or length(note) <= 500),
  status text not null default 'active'
    constraint table_reservations_status_check check (status in ('active', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists table_reservations_one_active
  on public.table_reservations (table_id)
  where status = 'active';

create index if not exists table_reservations_workspace_created
  on public.table_reservations (workspace_id, created_at desc);

alter table public.table_reservations enable row level security;

revoke all on table public.table_reservations from anon, authenticated;
grant select on table public.table_reservations to authenticated;

drop policy if exists table_reservations_select_member on public.table_reservations;
create policy table_reservations_select_member
  on public.table_reservations
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- Vlasnik/menadžer: završi ili otkaži rezervaciju (sto se oslobađa).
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
  if p_status not in ('done', 'cancelled') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  update public.table_reservations
  set status = p_status, updated_at = now()
  where id = p_reservation_id and status = 'active';
end;
$$;

revoke all on function public.set_table_reservation_status(uuid, text) from public, anon;
grant execute on function public.set_table_reservation_status(uuid, text) to authenticated;

-- Gost rezerviše sto. Samo service_role: server action prvo radi rate limit.
create or replace function public.create_table_reservation(
  p_table_id uuid,
  p_email text,
  p_phone text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table public.floor_tables%rowtype;
  v_id uuid;
begin
  select * into v_table from public.floor_tables where id = p_table_id for update;
  if v_table.id is null or not tenant_private.workspace_has_feature(v_table.workspace_id, 'tableReservations') then
    raise exception 'TABLE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not v_table.available then
    raise exception 'TABLE_TAKEN' using errcode = 'P0001';
  end if;

  begin
    insert into public.table_reservations (workspace_id, table_id, table_name, email, phone, note)
    values (v_table.workspace_id, v_table.id, v_table.name, trim(p_email), trim(p_phone), nullif(trim(coalesce(p_note, '')), ''))
    returning id into v_id;
  exception when unique_violation then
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

revoke all on function public.create_table_reservation(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_table_reservation(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Javni pregled (anon + authenticated)
-- ---------------------------------------------------------------------------
-- Lokal je javan kad ima Pro+ i bar jedan sačuvan sto.
-- shortcut: workspace_has_feature po lokalu; ako lokala bude hiljade, keširati plan u koloni.
create or replace function public.public_reservation_venues()
returns table (id uuid, name text, rating numeric, rating_count integer, table_count integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    w.id,
    w.name,
    coalesce(round(avg(r.rating)::numeric, 1), 0) as rating,
    count(r.rating)::integer as rating_count,
    t.n::integer as table_count
  from public.workspaces w
  join (select workspace_id, count(*) as n from public.floor_tables group by workspace_id) t on t.workspace_id = w.id
  left join public.google_reviews r on r.workspace_id = w.id and r.rating is not null
  where tenant_private.workspace_has_feature(w.id, 'tableReservations')
  group by w.id, w.name, t.n
  order by w.name;
$$;

revoke all on function public.public_reservation_venues() from public;
grant execute on function public.public_reservation_venues() to anon, authenticated;

create or replace function public.public_reservation_venue(p_workspace_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', w.id,
    'name', w.name,
    'width', coalesce(fp.width, 1000),
    'height', coalesce(fp.height, 600),
    'items', coalesce(fp.items, '[]'::jsonb),
    'menu', coalesce(vm.items, '[]'::jsonb),
    'rating', (select coalesce(round(avg(rating)::numeric, 1), 0) from public.google_reviews where workspace_id = w.id and rating is not null),
    'rating_count', (select count(rating) from public.google_reviews where workspace_id = w.id),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'shape', f.shape, 'seats', f.seats,
        'x', f.x, 'y', f.y, 'rotation', f.rotation, 'zone', f.zone,
        'status', case
          when not f.available then 'unavailable'
          when exists (select 1 from public.table_reservations tr where tr.table_id = f.id and tr.status = 'active') then 'reserved'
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

revoke all on function public.public_reservation_venue(uuid) from public;
grant execute on function public.public_reservation_venue(uuid) to anon, authenticated;
