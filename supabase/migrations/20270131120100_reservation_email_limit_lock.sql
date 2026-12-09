-- QA-004: the "max 2 active reservations per email per venue" check was a plain
-- count(*) with no lock, so parallel requests could both pass it. Same function
-- as 20270129120200_reservations_hardening.sql plus a transaction advisory lock
-- on (workspace, email) before the count.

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

  -- Serialize requests for the same guest at the same venue so two parallel calls
  -- cannot both see count = 1 and create a third active reservation.
  perform pg_advisory_xact_lock(hashtextextended('reservation:' || v_table.workspace_id::text || ':' || v_email, 0));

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
