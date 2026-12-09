-- Update 2.1, group 3 (S3, S4): public reservations.
--
-- S3: the guest must confirm their email before a reservation exists for the venue.
--   unverified --(guest clicks link within 15 min)--> pending --(owner)--> confirmed | rejected
--   unverified --(15 min pass)--> expired   (lazy: no cron; expired rows never hold a table)
--   pending | confirmed --(owner)--> done | cancelled   (unchanged, 20270119120000)
--   An unverified row holds its slot only until expires_at, so an unconfirmed address
--   cannot block tables; the owner is emailed only after the guest confirms.
--   At most 2 open reservations (unverified/pending/confirmed, not yet ended) per email per venue.
-- S4: venues are listed and bookable only after the owner opts in
--   (workspaces.reservations_public, default false: every venue is hidden until switched on).
--
-- Functions re-created here use search_path = '' with qualified names (group 7).

-- ---------------------------------------------------------------------------
-- S4: opt-in flag (no UPDATE grant: changed only through set_reservations_public)
-- ---------------------------------------------------------------------------
alter table public.workspaces
  add column if not exists reservations_public boolean not null default false;

create or replace function public.set_reservations_public(p_workspace_id uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- is_member also requires aal2 for factor users (mfa_satisfied).
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
  update public.workspaces set reservations_public = coalesce(p_public, false) where id = p_workspace_id;
end;
$$;

revoke all on function public.set_reservations_public(uuid, boolean) from public, anon;
grant execute on function public.set_reservations_public(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- S3: email confirmation state
-- ---------------------------------------------------------------------------
alter table public.table_reservations
  add column if not exists confirm_token_hash text,
  add column if not exists expires_at timestamptz;

create unique index if not exists table_reservations_confirm_token
  on public.table_reservations (confirm_token_hash) where confirm_token_hash is not null;

alter table public.table_reservations
  drop constraint if exists table_reservations_status_check,
  drop constraint if exists table_reservations_no_overlap;

alter table public.table_reservations
  add constraint table_reservations_status_check
    check (status in ('unverified', 'pending', 'confirmed', 'rejected', 'done', 'cancelled', 'expired')),
  add constraint table_reservations_no_overlap
    exclude using gist (table_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('unverified', 'pending', 'confirmed'));

-- ---------------------------------------------------------------------------
-- Guest creates an unverified reservation (service_role only, after Turnstile + rate limits)
-- ---------------------------------------------------------------------------
drop function if exists public.create_table_reservation(uuid, text, text, text, timestamptz, integer);

create or replace function public.create_table_reservation(
  p_table_id uuid,
  p_email text,
  p_phone text,
  p_note text,
  p_starts_at timestamptz,
  p_guests integer,
  p_token_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table public.floor_tables%rowtype;
  v_minutes integer;
  v_id uuid;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_TOKEN' using errcode = '22023';
  end if;
  select * into v_table from public.floor_tables where id = p_table_id;
  if v_table.id is null
    or not exists (select 1 from public.workspaces w where w.id = v_table.workspace_id and w.reservations_public)
    or not tenant_private.workspace_has_feature(v_table.workspace_id, 'tableReservations') then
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

  -- Lazy expiry: unconfirmed rows past their window stop holding a slot.
  update public.table_reservations
  set status = 'expired', confirm_token_hash = null, updated_at = now()
  where workspace_id = v_table.workspace_id and status = 'unverified' and expires_at <= now();

  if (
    select count(*) from public.table_reservations tr
    where tr.workspace_id = v_table.workspace_id
      and lower(tr.email) = v_email
      and tr.status in ('unverified', 'pending', 'confirmed')
      and tr.ends_at > now()
  ) >= 2 then
    raise exception 'TOO_MANY_RESERVATIONS' using errcode = 'P0001';
  end if;

  select coalesce((select fp.reservation_minutes from public.floor_plans fp where fp.workspace_id = v_table.workspace_id), 120)
  into v_minutes;

  begin
    insert into public.table_reservations (
      workspace_id, table_id, table_name, email, phone, note, starts_at, ends_at, guests,
      status, confirm_token_hash, expires_at
    )
    values (
      v_table.workspace_id, v_table.id, v_table.name, trim(p_email), trim(p_phone),
      nullif(trim(coalesce(p_note, '')), ''),
      p_starts_at, p_starts_at + make_interval(mins => v_minutes), p_guests,
      'unverified', p_token_hash, now() + interval '15 minutes'
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'TABLE_TAKEN' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'id', v_id,
    'workspace_id', v_table.workspace_id,
    'workspace_name', (select w.name from public.workspaces w where w.id = v_table.workspace_id),
    'table_name', v_table.name,
    'seats', v_table.seats
  );
end;
$$;

revoke all on function public.create_table_reservation(uuid, text, text, text, timestamptz, integer, text) from public, anon, authenticated;
grant execute on function public.create_table_reservation(uuid, text, text, text, timestamptz, integer, text) to service_role;

-- ---------------------------------------------------------------------------
-- Guest confirms (service_role only). Returns the details for the owner email;
-- 'already' = true when the link was used before (no second owner email).
-- ---------------------------------------------------------------------------
create or replace function public.confirm_table_reservation(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.table_reservations%rowtype;
begin
  update public.table_reservations
  set status = 'pending', expires_at = null, updated_at = now()
  where confirm_token_hash = p_token_hash and status = 'unverified' and expires_at > now()
  returning * into r;

  if r.id is null then
    if exists (
      select 1 from public.table_reservations
      where confirm_token_hash = p_token_hash and status in ('pending', 'confirmed')
    ) then
      return jsonb_build_object('already', true);
    end if;
    raise exception 'RESERVATION_EXPIRED' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'already', false,
    'workspace_id', r.workspace_id,
    'workspace_name', (select w.name from public.workspaces w where w.id = r.workspace_id),
    'table_name', r.table_name,
    'seats', (select f.seats from public.floor_tables f where f.id = r.table_id),
    'starts_at', r.starts_at,
    'guests', r.guests,
    'email', r.email,
    'phone', r.phone,
    'note', coalesce(r.note, '')
  );
end;
$$;

revoke all on function public.confirm_table_reservation(text) from public, anon, authenticated;
grant execute on function public.confirm_table_reservation(text) to service_role;

-- ---------------------------------------------------------------------------
-- Public list / venue: only opted-in venues; a live unverified row shows as pending
-- ---------------------------------------------------------------------------
create or replace function public.public_reservation_venues()
returns table (id uuid, name text, rating numeric, rating_count integer, table_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.id,
    w.name,
    coalesce(round(avg(r.rating)::numeric, 1), 0) as rating,
    count(r.rating)::integer as rating_count,
    t.n::integer as table_count
  from public.workspaces w
  join (select ft.workspace_id, count(*) as n from public.floor_tables ft group by ft.workspace_id) t on t.workspace_id = w.id
  left join public.google_reviews r on r.workspace_id = w.id and r.rating is not null
  where w.reservations_public
    and tenant_private.workspace_has_feature(w.id, 'tableReservations')
  group by w.id, w.name, t.n
  order by w.name;
$$;

revoke all on function public.public_reservation_venues() from public;
grant execute on function public.public_reservation_venues() to anon, authenticated;

create or replace function public.public_reservation_venue(p_workspace_id uuid, p_at timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with slot as (
    select tstzrange(
      coalesce(p_at, now()),
      coalesce(p_at, now()) + make_interval(mins => coalesce((select fp.reservation_minutes from public.floor_plans fp where fp.workspace_id = p_workspace_id), 120))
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
    'rating', (select coalesce(round(avg(g.rating)::numeric, 1), 0) from public.google_reviews g where g.workspace_id = w.id and g.rating is not null),
    'rating_count', (select count(g.rating) from public.google_reviews g where g.workspace_id = w.id),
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
            where tr.table_id = f.id
              and (tr.status = 'pending' or (tr.status = 'unverified' and tr.expires_at > now()))
              and tstzrange(tr.starts_at, tr.ends_at) && slot.r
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
    and w.reservations_public
    and tenant_private.workspace_has_feature(w.id, 'tableReservations');
$$;

revoke all on function public.public_reservation_venue(uuid, timestamptz) from public;
grant execute on function public.public_reservation_venue(uuid, timestamptz) to anon, authenticated;
