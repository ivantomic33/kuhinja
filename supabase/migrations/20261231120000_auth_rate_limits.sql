-- Fixed-window rate limits for the password auth server actions (login,
-- registration, forgot-password). Supabase Auth only sees the Next.js server
-- IP for those calls, so its own per-IP limits cannot tell attackers apart.
--
-- Keys are SHA-256 hex digests computed by the app (of the client IP or the
-- normalised email), never the raw value. Only the service role may call the
-- RPC; the table is not reachable through the API at all.
-- Re-runnable: table, index and function are created idempotently.

create table if not exists tenant_private.auth_rate_limits (
  bucket text not null check (bucket ~ '^[a-z_:]{1,40}$'),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits > 0),
  primary key (bucket, key_hash, window_start)
);

create index if not exists auth_rate_limits_window_idx
  on tenant_private.auth_rate_limits (window_start);

alter table tenant_private.auth_rate_limits enable row level security;
revoke all on table tenant_private.auth_rate_limits from public, anon, authenticated;

-- Counts one hit and returns true while the caller is still within p_limit
-- hits for the current window of p_window_seconds.
create or replace function public.auth_rate_limit_hit(
  p_bucket text,
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_bucket is null or p_bucket !~ '^[a-z_:]{1,40}$'
     or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_limit is null or p_limit < 1 or p_limit > 10000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'RATE_LIMIT_INVALID' using errcode = '22023';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into tenant_private.auth_rate_limits as r (bucket, key_hash, window_start, hits)
  values (p_bucket, p_key_hash, v_window, 1)
  on conflict (bucket, key_hash, window_start)
  do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- Opportunistic cleanup: windows are at most a day long.
  if random() < 0.01 then
    delete from tenant_private.auth_rate_limits
    where window_start < clock_timestamp() - interval '2 days';
  end if;

  return v_hits <= p_limit;
end
$$;

revoke all on function public.auth_rate_limit_hit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.auth_rate_limit_hit(text, text, integer, integer)
  to service_role;
