-- PostgREST matches JSON strings to text arguments. The uuid token parameter
-- made claim_billing_lock missing from the schema cache (PGRST202), which
-- blocked every Paddle checkout. Keep the stored token as uuid.
create table if not exists public.billing_locks (
  key text primary key,
  token uuid not null,
  expires_at timestamptz not null,
  authorized_session_id uuid
);
alter table public.billing_locks enable row level security;
revoke all on public.billing_locks from public, anon, authenticated;
grant all on public.billing_locks to service_role;

drop function if exists public.claim_billing_lock(text, uuid);
drop function if exists public.release_billing_lock(text, uuid);
drop function if exists public.claim_billing_lock(text, text);
drop function if exists public.release_billing_lock(text, text);

create function public.claim_billing_lock(p_key text, p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  claimed integer;
begin
  insert into public.billing_locks as held(key, token, expires_at)
    values (p_key, p_token::uuid, clock_timestamp() + interval '5 minutes')
  on conflict (key) do update
    set token = excluded.token, expires_at = excluded.expires_at, authorized_session_id = null
    where held.expires_at <= clock_timestamp();
  get diagnostics claimed = row_count;
  return claimed > 0;
end
$$;

create function public.release_billing_lock(p_key text, p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.billing_locks where key = p_key and token = p_token::uuid
$$;

revoke all on function public.claim_billing_lock(text, text) from public, anon, authenticated;
revoke all on function public.release_billing_lock(text, text) from public, anon, authenticated;
grant execute on function public.claim_billing_lock(text, text) to service_role;
grant execute on function public.release_billing_lock(text, text) to service_role;

notify pgrst, 'reload schema';
