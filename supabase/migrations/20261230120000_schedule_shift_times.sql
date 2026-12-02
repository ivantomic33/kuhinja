-- Editable shift templates (Jutro / Popodne / Noć / Dupla) per schedule location.
-- shift_times is null until the owner saves custom times; the app falls back to
-- the built-in defaults (07–15, 15–23, 22–06, 10–22) for any missing template.
-- Re-runnable: column, constraint and functions are created idempotently.

alter table public.schedule_locations
  add column if not exists shift_times jsonb;

alter table public.schedule_locations drop constraint if exists schedule_locations_shift_times_check;
alter table public.schedule_locations add constraint schedule_locations_shift_times_check
  check (shift_times is null or jsonb_typeof(shift_times) = 'object');

-- Read: anyone who can open the location (owner or active employee).
create or replace function public.schedule_shift_times(p_location uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  scope record;
begin
  if p_location is null then return null; end if;
  select * into scope from public.schedule_scope(p_location, false);
  if not found or scope.location_id is distinct from p_location then return null; end if;
  return (select l.shift_times from public.schedule_locations l where l.id = p_location);
end
$$;

-- Write: owner only. Every template needs start/end on :00 or :30 and start <> end
-- (end before start means the shift crosses midnight).
create or replace function public.schedule_set_shift_times(p_location uuid, p_times jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  scope record;
  code text;
  entry jsonb;
  clean jsonb := '{}'::jsonb;
  time_pattern constant text := '^([01][0-9]|2[0-3]):(00|30)$';
begin
  if p_location is null then raise exception 'SCHEDULE_FORBIDDEN' using errcode = '42501'; end if;
  select * into scope from public.schedule_scope(p_location, false);
  if not found or scope.location_id is distinct from p_location or scope.member_id is not null then
    raise exception 'SCHEDULE_FORBIDDEN' using errcode = '42501';
  end if;

  if p_times is null or jsonb_typeof(p_times) <> 'object' then
    raise exception 'SCHEDULE_INVALID' using errcode = '22023';
  end if;
  if exists (select from jsonb_object_keys(p_times) k where k not in ('J', 'P', 'N', 'D')) then
    raise exception 'SCHEDULE_INVALID' using errcode = '22023';
  end if;

  foreach code in array array['J', 'P', 'N', 'D'] loop
    entry := p_times -> code;
    if entry is null then raise exception 'SCHEDULE_INVALID' using errcode = '22023'; end if;
    if jsonb_typeof(entry) <> 'object'
      or jsonb_typeof(entry -> 'start') is distinct from 'string'
      or jsonb_typeof(entry -> 'end') is distinct from 'string'
      or (entry ->> 'start') !~ time_pattern
      or (entry ->> 'end') !~ time_pattern
      or (entry ->> 'start') = (entry ->> 'end')
    then
      raise exception 'SCHEDULE_INVALID' using errcode = '22023';
    end if;
    clean := clean || jsonb_build_object(code, jsonb_build_object('start', entry ->> 'start', 'end', entry ->> 'end'));
  end loop;

  update public.schedule_locations set shift_times = clean where id = p_location;
  return clean;
end
$$;

revoke all on function public.schedule_shift_times(uuid) from public, anon, authenticated;
revoke all on function public.schedule_set_shift_times(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.schedule_shift_times(uuid) to authenticated;
grant execute on function public.schedule_set_shift_times(uuid, jsonb) to authenticated;

-- Public /r/[token]: same sanitized preview plus the location's template times,
-- so a shared schedule shows the owner's Jutro/Popodne/... hours. shift_times
-- only ever holds {J|P|N|D: {start, end}} (validated above), no business data.
create or replace function public.schedule_public(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select tenant_private.schedule_share_payload(s.preview)
    || case when l.shift_times is not null
         then jsonb_build_object('shiftTimes', l.shift_times)
         else '{}'::jsonb end
  from public.schedule_share_links s
  join public.schedule_locations l on l.id = s.location_id
  where s.token = p_token
    and s.revoked_at is null
    and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

revoke all on function public.schedule_public(uuid) from public;
grant execute on function public.schedule_public(uuid) to anon, authenticated;
