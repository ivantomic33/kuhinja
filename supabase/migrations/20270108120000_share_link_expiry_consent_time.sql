-- 1. Public schedule share links expire 14 days after the week ends (Sunday).
--    Generated from `monday`, so re-sharing a week never needs an app-side value.
alter table public.schedule_share_links
  add column if not exists expires_at date
    generated always as (monday + 20) stored;

comment on column public.schedule_share_links.expires_at is
  'Last day the public link works: the week''s Sunday + 14 days. schedule_public ignores later requests.';

-- Same body as 20261230120000_schedule_shift_times.sql plus the expiry check.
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
    and s.expires_at >= current_date
    and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

revoke all on function public.schedule_public(uuid) from public;
grant execute on function public.schedule_public(uuid) to anon, authenticated;

-- 2. Consent time is evidence: always the server's clock, whoever inserts
--    (authenticated via PostgREST or the service-role retry in lib/legal/consent.ts).
--    Versions are checked against LEGAL_VERSIONS in the app before insert.
create or replace function public.legal_consents_server_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.accepted_at := now();
  return new;
end;
$$;

revoke all on function public.legal_consents_server_time() from public, anon, authenticated;

drop trigger if exists legal_consents_server_time on public.legal_consents;
create trigger legal_consents_server_time
  before insert on public.legal_consents
  for each row execute function public.legal_consents_server_time();
