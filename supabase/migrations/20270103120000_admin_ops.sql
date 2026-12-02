-- Admin panel: operations.
--
--  * login_events: one row per Auth session (trigger on auth.sessions when the
--    platform allows it, plus login_event_record() from the app as a fallback;
--    both dedupe on session_id). Daily activity, per-user history, admin
--    sign-in from a new IP.
--  * admin_system_health(): billing webhooks, cron (digest + alerts), blocked
--    auth attempts, sign-ins.
--  * admin_alert_log / admin_alerts_scan(): owner alerts (failed payment, ticket
--    waiting > 24 h, signup spike, dangerous action by another admin, admin
--    sign-in from a new IP). Called only by the cron route with service_role.
--  * Tickets: assignment, tags, internal notes, canned replies (admin-only
--    tables, users never see them).
--  * Bulk actions: resend confirmation (log), extend manual plans, purge
--    unconfirmed accounts older than 30 days.
--  * GDPR: export one user's data, permanent deletion with reason + audit.
--
-- Editor-safe: the whole body is ONE statement (a DO block that executes it),
-- so it applies completely or not at all. Re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

-- =====================================================================
-- Login events
-- =====================================================================
create table if not exists public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid,
  occurred_at timestamptz not null default now(),
  ip inet,
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  is_admin boolean not null default false,
  new_ip boolean not null default false
);
create unique index if not exists login_events_session_uidx on public.login_events (session_id) where session_id is not null;
create index if not exists login_events_user_idx on public.login_events (user_id, occurred_at desc);
create index if not exists login_events_occurred_idx on public.login_events (occurred_at);
create index if not exists login_events_admin_new_ip_idx on public.login_events (occurred_at) where is_admin and new_ip;
alter table public.login_events enable row level security;
revoke all on public.login_events from public, anon, authenticated;

-- Internal writer. new_ip only when the user signed in before (first login is not "new").
create or replace function public.login_event_insert(p_user_id uuid, p_session_id uuid, p_ip inet, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_prior boolean;
  v_seen boolean;
begin
  if p_user_id is null then
    return;
  end if;
  select
    exists (select 1 from public.login_events e where e.user_id = p_user_id and e.session_id is distinct from p_session_id),
    p_ip is not null and exists (
      select 1 from public.login_events e
      where e.user_id = p_user_id and e.ip = p_ip and e.session_id is distinct from p_session_id
    )
  into v_prior, v_seen;
  insert into public.login_events as le (user_id, session_id, ip, user_agent, is_admin, new_ip)
  values (
    p_user_id, p_session_id, p_ip, left(p_user_agent, 400),
    exists (select 1 from public.app_admins a where a.user_id = p_user_id),
    v_prior and p_ip is not null and not v_seen
  )
  on conflict (session_id) where session_id is not null do update
  set ip = coalesce(le.ip, excluded.ip),
      user_agent = coalesce(le.user_agent, excluded.user_agent),
      new_ip = le.new_ip or (le.ip is null and excluded.new_ip);
end
$fn$;

-- Trigger body: never blocks a sign-in.
create or replace function public.login_events_from_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v jsonb := to_jsonb(new);
begin
  begin
    perform public.login_event_insert(
      new.user_id, new.id, public.admin_safe_inet(v ->> 'ip'), v ->> 'user_agent'
    );
  exception when others then
    null;
  end;
  return new;
end
$fn$;

-- App fallback (password login, OAuth/email callback). Only for the caller's own
-- session, only within 10 minutes of its creation, at most one row per session.
create or replace function public.login_event_record(p_ip text default null, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
begin
  if v_uid is null then
    return;
  end if;
  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then
    v_sid := null;
  end;
  if v_sid is null then
    return;
  end if;
  if not exists (
    select 1 from auth.sessions s
    where s.id = v_sid and s.user_id = v_uid and s.created_at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  perform public.login_event_insert(v_uid, v_sid, public.admin_safe_inet(p_ip), p_user_agent);
end
$fn$;

-- Daily sign-ins (reader+: numbers only).
create or replace function public.admin_login_activity(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_days integer := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today date := (now() at time zone 'Europe/Belgrade')::date;
  v_since date;
  v_since_ts timestamptz;
begin
  perform public.admin_require('reader');
  v_since := v_today - (v_days - 1);
  v_since_ts := v_since::timestamp at time zone 'Europe/Belgrade';
  return jsonb_build_object(
    'days', v_days,
    'tracking_since', (select min(e.occurred_at) from public.login_events e),
    'unique_users', (select count(distinct e.user_id) from public.login_events e where e.occurred_at >= v_since_ts),
    'logins', (select count(*) from public.login_events e where e.occurred_at >= v_since_ts),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day::date, 'users', coalesce(x.users, 0), 'logins', coalesce(x.logins, 0)) order by d.day)
      from generate_series(v_since::timestamp, v_today::timestamp, interval '1 day') as d(day)
      left join (
        select (e.occurred_at at time zone 'Europe/Belgrade')::date as day,
               count(distinct e.user_id) as users,
               count(*) as logins
        from public.login_events e
        where e.occurred_at >= v_since_ts
        group by 1
      ) x on x.day = d.day::date
    ), '[]'::jsonb)
  );
end
$fn$;

-- Per-user sign-in history (support+: IPs are personal data).
create or replace function public.admin_login_history(p_user_id uuid, p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'at', e.occurred_at, 'ip', host(e.ip), 'user_agent', e.user_agent, 'new_ip', e.new_ip
    ) order by e.occurred_at desc)
    from (
      select * from public.login_events le
      where le.user_id = p_user_id
      order by le.occurred_at desc
      limit least(greatest(coalesce(p_limit, 20), 1), 50)
    ) e
  ), '[]'::jsonb);
end
$fn$;

-- =====================================================================
-- Owner alerts
-- =====================================================================
create table if not exists public.admin_alert_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('payment_failed', 'ticket_stale', 'signup_spike', 'dangerous_action', 'admin_new_ip')),
  dedup_key text not null unique check (char_length(dedup_key) <= 200),
  title text not null check (char_length(title) <= 200),
  body text not null check (char_length(body) <= 1000),
  link text check (link is null or link ~ '^/admin(/|\?|$)'),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text check (last_error is null or char_length(last_error) <= 300)
);
create index if not exists admin_alert_log_pending_idx on public.admin_alert_log (id) where sent_at is null;
alter table public.admin_alert_log enable row level security;
revoke all on public.admin_alert_log from public, anon, authenticated;

create table if not exists public.admin_alert_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  sent integer not null default 0,
  failed integer not null default 0,
  channels text[] not null default '{}',
  error text check (error is null or char_length(error) <= 300)
);
alter table public.admin_alert_runs enable row level security;
revoke all on public.admin_alert_runs from public, anon, authenticated;

-- Detects new alert conditions (deduped by key) and returns what still has to be sent.
-- Bodies carry no customer names or emails: the message leaves for Telegram / email.
create or replace function public.admin_alerts_scan()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_last_hour integer;
  v_avg numeric;
  v_owners integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;

  -- 1) Failed payment (Paddle past_due), once per subscription event.
  insert into public.admin_alert_log (kind, dedup_key, title, body, link)
  select 'payment_failed',
         'past_due:' || s.user_id || ':' || extract(epoch from coalesce(s.paddle_event_at, s.updated_at))::bigint,
         'Neuspelo plaćanje',
         'Paket ' || initcap(coalesce(s.plan_key, '?')) || ' kasni sa uplatom od '
           || to_char(coalesce(s.paddle_event_at, s.updated_at) at time zone 'Europe/Belgrade', 'DD.MM. HH24:MI') || '.',
         '/admin/korisnici?n=' || s.user_id
  from public.subscriptions s
  where s.status = 'past_due'
    and coalesce(s.paddle_event_at, s.updated_at) > now() - interval '3 days'
  on conflict (dedup_key) do nothing;

  -- 2) Ticket waiting for support longer than 24 h (once per waiting period).
  insert into public.admin_alert_log (kind, dedup_key, title, body, link)
  select 'ticket_stale',
         'ticket:' || t.id || ':' || extract(epoch from t.updated_at)::bigint,
         'Tiket čeka odgovor duže od 24 h',
         'Čeka od ' || to_char(t.updated_at at time zone 'Europe/Belgrade', 'DD.MM. HH24:MI') || '.',
         '/admin/tiketi?tiket=' || t.id
  from public.support_tickets t
  where t.status = 'waiting_support'
    and t.updated_at < now() - interval '24 hours'
    and t.updated_at > now() - interval '14 days'
  on conflict (dedup_key) do nothing;

  -- 3) Signup spike: last hour vs. the hourly average of the previous 7 days.
  select count(*) into v_last_hour from auth.users u where u.created_at >= now() - interval '1 hour';
  select count(*)::numeric / (7 * 24) into v_avg
  from auth.users u
  where u.created_at >= now() - interval '7 days 1 hour' and u.created_at < now() - interval '1 hour';
  if v_last_hour >= greatest(10, ceil(v_avg * 4)) then
    insert into public.admin_alert_log (kind, dedup_key, title, body, link)
    values ('signup_spike',
            'signup_spike:' || to_char(date_trunc('hour', now()) at time zone 'UTC', 'YYYY-MM-DD"T"HH24'),
            'Nagli skok registracija',
            v_last_hour || ' novih naloga u poslednjih sat vremena (prosek ' || round(v_avg, 1) || '/h).',
            '/admin/korisnici')
    on conflict (dedup_key) do nothing;
  end if;

  -- 4) Dangerous action by another admin (non-owner roles; every owner when there are several).
  select count(*) into v_owners from public.app_admins a where a.role = 'owner';
  insert into public.admin_alert_log (kind, dedup_key, title, body, link)
  select 'dangerous_action',
         'audit:' || l.id,
         'Opasna admin akcija',
         left(l.actor_name, 80) || ' (' || coalesce(l.actor_role, '?') || ') · ' || l.action || ' · '
           || to_char(l.occurred_at at time zone 'Europe/Belgrade', 'DD.MM. HH24:MI'),
         '/admin/dnevnik?actor=' || l.actor_id
  from public.admin_audit_log l
  where l.dangerous
    and l.actor_id is not null
    and l.occurred_at > now() - interval '1 day'
    and (l.actor_role is distinct from 'owner' or v_owners > 1)
  order by l.id
  limit 50
  on conflict (dedup_key) do nothing;

  -- 5) Admin signed in from an IP never seen for that admin.
  insert into public.admin_alert_log (kind, dedup_key, title, body, link)
  select 'admin_new_ip',
         'login:' || e.id,
         'Admin prijava sa nove IP adrese',
         left(public.admin_actor_name(e.user_id), 80) || ' · ' || coalesce(host(e.ip), '?') || ' · '
           || to_char(e.occurred_at at time zone 'Europe/Belgrade', 'DD.MM. HH24:MI'),
         '/admin/sistem'
  from public.login_events e
  where e.is_admin and e.new_ip and e.occurred_at > now() - interval '1 day'
  on conflict (dedup_key) do nothing;

  -- Retention.
  delete from public.login_events where occurred_at < now() - interval '180 days';
  delete from public.admin_alert_log where created_at < now() - interval '90 days';
  delete from public.admin_alert_runs where ran_at < now() - interval '30 days';

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'body', a.body, 'link', a.link) order by a.id)
    from (
      select * from public.admin_alert_log p
      where p.sent_at is null and p.attempts < 5 and p.created_at > now() - interval '2 days'
      order by p.id
      limit 30
    ) a
  ), '[]'::jsonb);
end
$fn$;

create or replace function public.admin_alerts_finish(
  p_sent bigint[],
  p_failed bigint[],
  p_channels text[],
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;
  update public.admin_alert_log
  set sent_at = now(), attempts = attempts + 1, last_error = null
  where id = any (coalesce(p_sent, '{}'));
  update public.admin_alert_log
  set attempts = attempts + 1, last_error = left(coalesce(p_error, 'Slanje nije uspelo'), 300)
  where id = any (coalesce(p_failed, '{}'));
  insert into public.admin_alert_runs (sent, failed, channels, error)
  values (coalesce(cardinality(p_sent), 0), coalesce(cardinality(p_failed), 0),
          coalesce(p_channels, '{}'), left(p_error, 300));
end
$fn$;

-- =====================================================================
-- System health
-- =====================================================================
create or replace function public.admin_system_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text;
  v_today date := (now() at time zone 'Europe/Belgrade')::date;
  v_support boolean;
  v_owner boolean;
begin
  v_role := public.admin_require('reader');
  v_support := public.app_admin_rank(v_role) >= public.app_admin_rank('support');
  v_owner := v_role = 'owner';
  return jsonb_build_object(
    'role', v_role,
    'now', now(),
    'billing', jsonb_build_object(
      'last_event_at', (select max(b.received_at) from public.billing_events b),
      'events_24h', (select count(*) from public.billing_events b where b.received_at > now() - interval '24 hours'),
      'events_7d', (select count(*) from public.billing_events b where b.received_at > now() - interval '7 days'),
      'types_7d', coalesce((
        select jsonb_agg(jsonb_build_object('type', t.event_type, 'count', t.n) order by t.n desc)
        from (
          select b.event_type, count(*) as n from public.billing_events b
          where b.received_at > now() - interval '7 days'
          group by 1 order by 2 desc limit 8
        ) t
      ), '[]'::jsonb),
      'past_due', (select count(*) from public.subscriptions s where s.status = 'past_due'),
      'past_due_oldest_at', (select min(coalesce(s.paddle_event_at, s.updated_at)) from public.subscriptions s where s.status = 'past_due'),
      -- Active/trialing but the period ended more than a day ago: a renewal webhook was probably missed.
      'stale_periods', (
        select count(*) from public.subscriptions s
        where s.status in ('active', 'trialing') and s.current_period_end < now() - interval '1 day'
      )
    ),
    'cron', jsonb_build_object(
      'digest_last_at', (select max(r.sent_at) from public.digest_runs r),
      'digest_days', coalesce((
        select jsonb_agg(jsonb_build_object(
          'day', d.day::date,
          'runs', (select count(*) from public.digest_runs r where r.run_date = d.day::date)
        ) order by d.day)
        from generate_series((v_today - 6)::timestamp, v_today::timestamp, interval '1 day') as d(day)
      ), '[]'::jsonb),
      'alerts_last_run_at', (select max(r.ran_at) from public.admin_alert_runs r),
      'alerts_runs_24h', (select count(*) from public.admin_alert_runs r where r.ran_at > now() - interval '24 hours'),
      'alerts_last_error', (select r.error from public.admin_alert_runs r order by r.ran_at desc limit 1),
      'alerts_pending', (select count(*) from public.admin_alert_log a where a.sent_at is null and a.attempts < 5)
    ),
    'auth', jsonb_build_object(
      'blocked_24h', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', x.bucket, 'keys', x.keys, 'blocked', x.blocked) order by x.blocked desc)
        from (
          select r.bucket, count(*) as keys, sum(r.hits - l.lim) as blocked
          from tenant_private.auth_rate_limits r
          join (values
            ('login:ip', 30), ('login:email', 10), ('register:ip', 10),
            ('register:email', 3), ('forgot:ip', 10), ('forgot:email', 3),
            ('paddle_sync:user', 20)
          ) as l(bucket, lim) on l.bucket = r.bucket
          where r.window_start > now() - interval '24 hours' and r.hits > l.lim
          group by r.bucket
        ) x
      ), '[]'::jsonb),
      'tracking_since', (select min(e.occurred_at) from public.login_events e),
      'logins_24h', (select count(*) from public.login_events e where e.occurred_at > now() - interval '24 hours'),
      'users_24h', (select count(distinct e.user_id) from public.login_events e where e.occurred_at > now() - interval '24 hours'),
      'admin_new_ip_7d', (
        select count(*) from public.login_events e
        where e.is_admin and e.new_ip and e.occurred_at > now() - interval '7 days'
      ),
      'admin_logins', case when v_support then coalesce((
        select jsonb_agg(jsonb_build_object(
          'user_id', e.user_id, 'name', public.admin_actor_name(e.user_id), 'at', e.occurred_at,
          'ip', host(e.ip), 'user_agent', e.user_agent, 'new_ip', e.new_ip
        ) order by e.occurred_at desc)
        from (
          select * from public.login_events le
          where le.is_admin and le.occurred_at > now() - interval '30 days'
          order by le.occurred_at desc limit 15
        ) e
      ), '[]'::jsonb) end
    ),
    'alerts', case when v_owner then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'title', a.title, 'body', a.body, 'link', a.link,
        'created_at', a.created_at, 'sent_at', a.sent_at, 'attempts', a.attempts, 'last_error', a.last_error
      ) order by a.id desc)
      from (select * from public.admin_alert_log p order by p.id desc limit 15) a
    ), '[]'::jsonb) end
  );
end
$fn$;

-- =====================================================================
-- Tickets: assignment, tags, internal notes, canned replies
-- =====================================================================
create table if not exists public.support_ticket_meta (
  ticket_id uuid primary key references public.support_tickets (id) on delete cascade,
  assigned_to uuid references auth.users (id) on delete set null,
  tags text[] not null default '{}' check (tags <@ array['naplata', 'greska', 'pitanje']::text[]),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index if not exists support_ticket_meta_assigned_idx on public.support_ticket_meta (assigned_to) where assigned_to is not null;
alter table public.support_ticket_meta enable row level security;
revoke all on public.support_ticket_meta from public, anon, authenticated;

create table if not exists public.support_ticket_notes (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_notes_ticket_idx on public.support_ticket_notes (ticket_id, created_at);
alter table public.support_ticket_notes enable row level security;
revoke all on public.support_ticket_notes from public, anon, authenticated;

create table if not exists public.support_canned_replies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
alter table public.support_canned_replies enable row level security;
revoke all on public.support_canned_replies from public, anon, authenticated;

-- One call for the tickets page: list badges, selected ticket's meta + notes,
-- assignable admins and canned replies.
create or replace function public.support_ticket_admin_extra(p_ticket_ids uuid[], p_selected uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  if coalesce(cardinality(p_ticket_ids), 0) > 60 then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'meta', coalesce((
      select jsonb_object_agg(m.ticket_id::text, jsonb_build_object(
        'assigned_to', m.assigned_to,
        'assignee', case when m.assigned_to is not null then public.admin_actor_name(m.assigned_to) end,
        'tags', to_jsonb(m.tags),
        'notes', (select count(*) from public.support_ticket_notes n where n.ticket_id = m.ticket_id)
      ))
      from public.support_ticket_meta m
      where m.ticket_id = any (coalesce(p_ticket_ids, '{}') || coalesce(array[p_selected], '{}'))
    ), '{}'::jsonb),
    'notes', case when p_selected is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'author', n.author_name, 'body', n.body, 'at', n.created_at) order by n.created_at)
      from public.support_ticket_notes n where n.ticket_id = p_selected
    ), '[]'::jsonb) end,
    'admins', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', public.admin_actor_name(a.user_id), 'role', a.role)
        order by public.admin_actor_name(a.user_id))
      from public.app_admins a where a.role in ('owner', 'support')
    ), '[]'::jsonb),
    'canned', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'body', c.body) order by c.title)
      from public.support_canned_replies c where c.archived_at is null
    ), '[]'::jsonb),
    'me', auth.uid()
  );
end
$fn$;

create or replace function public.support_ticket_set_meta(
  p_ticket_id uuid,
  p_assigned_to uuid,
  p_tags text[],
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_tags text[];
  v_old public.support_ticket_meta;
  v_parts text[] := '{}';
begin
  perform public.admin_require('support');
  if not exists (select 1 from public.support_tickets t where t.id = p_ticket_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.app_admins a where a.user_id = p_assigned_to and a.role in ('owner', 'support')
  ) then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct t order by t), '{}') into v_tags
  from unnest(coalesce(p_tags, '{}')) as t;
  if not (v_tags <@ array['naplata', 'greska', 'pitanje']::text[]) then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;

  select * into v_old from public.support_ticket_meta m where m.ticket_id = p_ticket_id for update;
  if found and v_old.assigned_to is not distinct from p_assigned_to and v_old.tags = v_tags then
    return;
  end if;
  insert into public.support_ticket_meta as m (ticket_id, assigned_to, tags, updated_at, updated_by)
  values (p_ticket_id, p_assigned_to, v_tags, now(), auth.uid())
  on conflict (ticket_id) do update
  set assigned_to = excluded.assigned_to, tags = excluded.tags, updated_at = now(), updated_by = auth.uid();

  if v_old.assigned_to is distinct from p_assigned_to then
    v_parts := v_parts || case when p_assigned_to is null then 'bez dodele'
                               else 'dodeljen: ' || public.admin_actor_name(p_assigned_to) end;
  end if;
  if coalesce(v_old.tags, '{}') <> v_tags then
    v_parts := v_parts || ('oznake: ' || coalesce(nullif(array_to_string(v_tags, ', '), ''), 'bez oznaka'));
  end if;
  perform public.admin_audit_write('support.ticket_meta', 'Tiket · ' || array_to_string(v_parts, ' · '),
    'Dodela i oznake tiketa', 'ticket', p_ticket_id::text, null, p_ip, p_user_agent,
    jsonb_build_object('assigned_to', p_assigned_to, 'tags', to_jsonb(v_tags)), false);
end
$fn$;

create or replace function public.support_ticket_add_note(
  p_ticket_id uuid,
  p_body text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  perform public.admin_require('support');
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(btrim(p_body)) > 2000 then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if not exists (select 1 from public.support_tickets t where t.id = p_ticket_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  insert into public.support_ticket_notes (ticket_id, author_id, author_name, body)
  values (p_ticket_id, auth.uid(), public.admin_actor_name(auth.uid()), btrim(p_body))
  returning id into v_id;
  -- The note text stays out of the audit log (it may contain customer data).
  perform public.admin_audit_write('support.ticket_note', 'Interna beleška na tiketu', 'Interna beleška',
    'ticket', p_ticket_id::text, null, p_ip, p_user_agent, jsonb_build_object('note_id', v_id), false);
  return v_id;
end
$fn$;

create or replace function public.support_canned_save(
  p_id uuid,
  p_title text,
  p_body text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  perform public.admin_require('support');
  if p_title is null or char_length(btrim(p_title)) not between 1 and 80
     or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.support_canned_replies c where c.archived_at is null) >= 50 then
      raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
    end if;
    insert into public.support_canned_replies (title, body, created_by)
    values (btrim(p_title), btrim(p_body), auth.uid())
    returning id into v_id;
  else
    update public.support_canned_replies
    set title = btrim(p_title), body = btrim(p_body), updated_at = now()
    where id = p_id and archived_at is null
    returning id into v_id;
    if v_id is null then
      raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
    end if;
  end if;
  perform public.admin_audit_write('support.canned_save', 'Sačuvao šablon odgovora · ' || left(btrim(p_title), 80),
    'Šablon odgovora', 'canned_reply', v_id::text, left(btrim(p_title), 80), p_ip, p_user_agent, '{}'::jsonb, false);
  return v_id;
end
$fn$;

create or replace function public.support_canned_archive(
  p_id uuid,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_title text;
begin
  perform public.admin_require('support');
  update public.support_canned_replies set archived_at = now()
  where id = p_id and archived_at is null
  returning title into v_title;
  if v_title is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write('support.canned_archive', 'Obrisao šablon odgovora · ' || left(v_title, 80),
    'Šablon odgovora', 'canned_reply', p_id::text, left(v_title, 80), p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

-- =====================================================================
-- Bulk actions
-- =====================================================================
-- Emails for a bulk resend (the app calls Auth per address, then admin_log_bulk).
create or replace function public.admin_bulk_targets(p_user_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  if coalesce(cardinality(p_user_ids), 0) not between 1 and 50 then
    raise exception 'ADMIN_BULK_LIMIT' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', u.id, 'email', u.email, 'confirmed', u.email_confirmed_at is not null,
      'confirmation_sent_at', u.confirmation_sent_at
    ))
    from auth.users u where u.id = any (p_user_ids)
  ), '[]'::jsonb);
end
$fn$;

create or replace function public.admin_log_bulk(
  p_action text,
  p_user_ids uuid[],
  p_ok integer,
  p_failed integer,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  if p_action <> 'user.bulk_resend_confirmation' then
    raise exception 'ADMIN_UNKNOWN_ACTION' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_user_ids), 0) not between 1 and 50 then
    raise exception 'ADMIN_BULK_LIMIT' using errcode = '22023';
  end if;
  return public.admin_audit_write(p_action,
    'Grupno ponovo poslao potvrdu · ' || greatest(coalesce(p_ok, 0), 0) || ' poslato, '
      || greatest(coalesce(p_failed, 0), 0) || ' neuspešno',
    p_reason, 'bulk', null, null, p_ip, p_user_agent,
    jsonb_build_object('user_ids', to_jsonb(p_user_ids), 'ok', p_ok, 'failed', p_failed), false);
end
$fn$;

-- Extend the latest dated manual grant (active, or expired in the last 30 days)
-- by N days. Same mechanics as admin_grant_manual: close the current grant,
-- insert a new one, history stays. Unlimited grants and accounts without a
-- manual grant are skipped.
create or replace function public.admin_bulk_extend_manual(
  p_user_ids uuid[],
  p_days integer,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid;
  v_grant public.manual_entitlements;
  v_new_end timestamptz;
  v_new_id uuid;
  v_label text;
  v_done integer := 0;
  v_skipped integer := 0;
begin
  perform public.admin_require('support', true);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_days not in (7, 30, 90, 365) then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_user_ids), 0) not between 1 and 50 then
    raise exception 'ADMIN_BULK_LIMIT' using errcode = '22023';
  end if;

  foreach v_uid in array (select array_agg(distinct x) from unnest(p_user_ids) as x) loop
    perform pg_advisory_xact_lock(hashtext('manual_entitlements:' || v_uid::text));
    select * into v_grant
    from public.manual_entitlements m
    where m.user_id = v_uid and m.revoked_at is null
      and m.ends_at is not null and m.ends_at > now() - interval '30 days'
      and m.starts_at <= now()
    order by m.ends_at desc
    limit 1;
    if not found or exists (
      select 1 from public.manual_entitlements m
      where m.user_id = v_uid and m.revoked_at is null and m.ends_at is null and m.starts_at <= now()
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_new_end := greatest(v_grant.ends_at, now()) + make_interval(days => p_days);
    update public.manual_entitlements
    set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = 'Produžen grupnom akcijom'
    where user_id = v_uid and revoked_at is null and (ends_at is null or ends_at > now());
    insert into public.manual_entitlements (user_id, plan, starts_at, ends_at, reason, granted_by, source)
    values (v_uid, v_grant.plan, now(), v_new_end, btrim(p_reason), auth.uid(), 'admin')
    returning id into v_new_id;

    v_label := public.admin_actor_name(v_uid);
    perform public.admin_audit_write('user.manual_extend',
      'Produžio ' || initcap(v_grant.plan) || ' (ručno) za ' || p_days || ' d · ' || v_label,
      p_reason, 'user', v_uid::text, v_label, p_ip, p_user_agent,
      jsonb_build_object('plan', v_grant.plan, 'days', p_days, 'old_ends_at', v_grant.ends_at,
                         'ends_at', v_new_end, 'grant_id', v_new_id), false);
    v_done := v_done + 1;
  end loop;

  return jsonb_build_object('extended', v_done, 'skipped', v_skipped);
end
$fn$;

-- Unconfirmed accounts older than 30 days that never signed in and never paid.
create or replace function public.admin_purge_unconfirmed(
  p_reason text,
  p_dry_run boolean default true,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_ids uuid[];
  v_total integer;
begin
  perform public.admin_require('owner', not coalesce(p_dry_run, true));
  select count(*), (array_agg(c.id order by c.created_at))[1:500]
  into v_total, v_ids
  from (
    select u.id, u.created_at
    from auth.users u
    where u.email_confirmed_at is null
      and u.last_sign_in_at is null
      and u.created_at < now() - interval '30 days'
      and not exists (select 1 from public.app_admins a where a.user_id = u.id)
      and not exists (select 1 from public.subscriptions s where s.user_id = u.id)
      and not exists (select 1 from public.manual_entitlements m where m.user_id = u.id)
      and not exists (select 1 from public.profiles p where p.id = u.id and p.paddle_customer_id is not null)
      and not exists (select 1 from public.workspace_members wm
                      join public.workspace_members other on other.workspace_id = wm.workspace_id and other.user_id <> u.id
                      where wm.user_id = u.id)
  ) c;

  if coalesce(p_dry_run, true) then
    return jsonb_build_object('count', v_total, 'deleted', 0);
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if v_total = 0 then
    return jsonb_build_object('count', 0, 'deleted', 0);
  end if;

  perform public.admin_audit_write('user.purge_unconfirmed',
    'Obrisao nepotvrđene naloge starije od 30 dana · ' || cardinality(v_ids),
    p_reason, 'bulk', null, null, p_ip, p_user_agent,
    jsonb_build_object('count', cardinality(v_ids), 'user_ids', to_jsonb(v_ids)), true);
  set constraints public.recipe_items_ingredient_id_fkey deferred;
  delete from auth.users where id = any (v_ids);
  set constraints public.recipe_items_ingredient_id_fkey immediate;
  return jsonb_build_object('count', v_total, 'deleted', cardinality(v_ids));
end
$fn$;

-- =====================================================================
-- GDPR
-- =====================================================================
create or replace function public.admin_gdpr_export(
  p_user_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_label text;
  v_workspaces uuid[];
  v_venues uuid[];
  v_out jsonb;
begin
  perform public.admin_require('owner', true);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_label := public.admin_actor_name(p_user_id);
  select coalesce(array_agg(distinct v.id), '{}'), coalesce(array_agg(distinct v.workspace_id) filter (where v.workspace_id is not null), '{}')
  into v_venues, v_workspaces
  from public.venues v where v.owner_id = p_user_id;

  v_out := jsonb_build_object(
    'generated_at', now(),
    'user_id', p_user_id,
    'account', (
      select jsonb_build_object(
        'email', u.email, 'phone', u.phone, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'email_confirmed_at', u.email_confirmed_at,
        'providers', coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb),
        'user_metadata', coalesce(u.raw_user_meta_data, '{}'::jsonb)
      ) from auth.users u where u.id = p_user_id
    ),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = p_user_id),
    'legal_consents', coalesce((select jsonb_agg(to_jsonb(x) order by x.accepted_at) from public.legal_consents x where x.user_id = p_user_id), '[]'::jsonb),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(x)) from public.subscriptions x where x.user_id = p_user_id), '[]'::jsonb),
    'manual_plans', coalesce((
      select jsonb_agg(jsonb_build_object('plan', x.plan, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'revoked_at', x.revoked_at, 'source', x.source) order by x.created_at)
      from public.manual_entitlements x where x.user_id = p_user_id
    ), '[]'::jsonb),
    'suspensions', coalesce((
      select jsonb_agg(jsonb_build_object('reason', x.reason, 'suspended_at', x.suspended_at, 'lifted_at', x.lifted_at) order by x.suspended_at)
      from public.account_suspensions x where x.user_id = p_user_id
    ), '[]'::jsonb),
    'workspace_memberships', coalesce((select jsonb_agg(to_jsonb(x)) from public.workspace_members x where x.user_id = p_user_id), '[]'::jsonb),
    'workspaces_owned', coalesce((select jsonb_agg(to_jsonb(x)) from public.workspaces x where x.id = any (v_workspaces)), '[]'::jsonb),
    'venues', coalesce((select jsonb_agg(to_jsonb(x)) from public.venues x where x.id = any (v_venues)), '[]'::jsonb),
    'recipes', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from public.recipes r where r.venue_id = any (v_venues) limit 5000) x), '[]'::jsonb),
    'ingredients', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from public.ingredients i where i.venue_id = any (v_venues) limit 5000) x), '[]'::jsonb),
    'suppliers', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from public.suppliers s where s.workspace_id = any (v_workspaces) limit 2000) x), '[]'::jsonb),
    'support_tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'subject', t.subject, 'status', t.status, 'created_at', t.created_at,
        'messages', coalesce((
          select jsonb_agg(jsonb_build_object('sender', m.sender, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
          from public.support_ticket_messages m where m.ticket_id = t.id
        ), '[]'::jsonb)
      ) order by t.created_at)
      from public.support_tickets t where t.user_id = p_user_id
    ), '[]'::jsonb),
    'logins', coalesce((
      select jsonb_agg(jsonb_build_object('at', e.occurred_at, 'ip', host(e.ip), 'user_agent', e.user_agent) order by e.occurred_at desc)
      from public.login_events e where e.user_id = p_user_id
    ), '[]'::jsonb),
    'staff_notes', coalesce((
      select jsonb_agg(jsonb_build_object('body', n.body, 'created_at', n.created_at) order by n.created_at)
      from public.admin_notes n where n.account_user_id = p_user_id
    ), '[]'::jsonb)
  );

  perform public.admin_audit_write('user.gdpr_export', 'GDPR izvoz podataka · ' || v_label, p_reason,
    'user', p_user_id::text, v_label, p_ip, p_user_agent, '{}'::jsonb, true);
  return v_out;
end
$fn$;

-- What the app needs before a GDPR deletion (Paddle customer to cancel first).
create or replace function public.admin_gdpr_delete_preflight(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner', true);
  return (
    select jsonb_build_object(
      'email', u.email,
      'is_admin', exists (select 1 from public.app_admins a where a.user_id = u.id),
      'paddle_customer_id', (select p.paddle_customer_id from public.profiles p where p.id = u.id)
    )
    from auth.users u where u.id = p_user_id
  );
end
$fn$;

-- Permanent deletion on the user's request. The audit row keeps only the id,
-- a hash of the email and the reason (no name), and is written in the same
-- transaction as the delete.
create or replace function public.admin_gdpr_delete(
  p_user_id uuid,
  p_confirm_email text,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text;
begin
  perform public.admin_require('owner', true);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_DELETE_ADMIN' using errcode = '42501';
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = p_user_id for update;
  if not found then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.app_admins a where a.user_id = p_user_id) then
    raise exception 'ADMIN_DELETE_ADMIN' using errcode = '42501';
  end if;
  if v_email is null or lower(btrim(coalesce(p_confirm_email, ''))) <> v_email then
    raise exception 'ADMIN_CONFIRM_MISMATCH' using errcode = '22023';
  end if;

  perform public.admin_audit_write('user.gdpr_delete', 'Trajno obrisao nalog (GDPR zahtev)', p_reason,
    'user', p_user_id::text, 'Obrisan korisnik', p_ip, p_user_agent,
    jsonb_build_object('email_sha256', encode(sha256(convert_to(v_email, 'UTF8')), 'hex')), true);

  insert into public.paddle_released_customers (customer_id, former_user_id)
  select p.paddle_customer_id, p.id from public.profiles p
  where p.id = p_user_id and p.paddle_customer_id is not null
  on conflict (customer_id) do update set former_user_id = excluded.former_user_id;

  set constraints public.recipe_items_ingredient_id_fkey deferred;
  delete from auth.users where id = p_user_id;
  set constraints public.recipe_items_ingredient_id_fkey immediate;
  return true;
end
$fn$;

-- =====================================================================
-- Grants
-- =====================================================================
revoke all on function public.login_event_insert(uuid, uuid, inet, text) from public, anon, authenticated, service_role;
revoke all on function public.login_events_from_session() from public, anon, authenticated, service_role;
revoke all on function public.login_event_record(text, text) from public, anon, service_role;
grant execute on function public.login_event_record(text, text) to authenticated;

revoke all on function public.admin_alerts_scan() from public, anon, authenticated;
grant execute on function public.admin_alerts_scan() to service_role;
revoke all on function public.admin_alerts_finish(bigint[], bigint[], text[], text) from public, anon, authenticated;
grant execute on function public.admin_alerts_finish(bigint[], bigint[], text[], text) to service_role;

revoke all on function public.admin_login_activity(integer) from public, anon, service_role;
grant execute on function public.admin_login_activity(integer) to authenticated;
revoke all on function public.admin_login_history(uuid, integer) from public, anon, service_role;
grant execute on function public.admin_login_history(uuid, integer) to authenticated;
revoke all on function public.admin_system_health() from public, anon, service_role;
grant execute on function public.admin_system_health() to authenticated;

revoke all on function public.support_ticket_admin_extra(uuid[], uuid) from public, anon, service_role;
grant execute on function public.support_ticket_admin_extra(uuid[], uuid) to authenticated;
revoke all on function public.support_ticket_set_meta(uuid, uuid, text[], text, text) from public, anon, service_role;
grant execute on function public.support_ticket_set_meta(uuid, uuid, text[], text, text) to authenticated;
revoke all on function public.support_ticket_add_note(uuid, text, text, text) from public, anon, service_role;
grant execute on function public.support_ticket_add_note(uuid, text, text, text) to authenticated;
revoke all on function public.support_canned_save(uuid, text, text, text, text) from public, anon, service_role;
grant execute on function public.support_canned_save(uuid, text, text, text, text) to authenticated;
revoke all on function public.support_canned_archive(uuid, text, text) from public, anon, service_role;
grant execute on function public.support_canned_archive(uuid, text, text) to authenticated;

revoke all on function public.admin_bulk_targets(uuid[]) from public, anon, service_role;
grant execute on function public.admin_bulk_targets(uuid[]) to authenticated;
revoke all on function public.admin_log_bulk(text, uuid[], integer, integer, text, text, text) from public, anon, service_role;
grant execute on function public.admin_log_bulk(text, uuid[], integer, integer, text, text, text) to authenticated;
revoke all on function public.admin_bulk_extend_manual(uuid[], integer, text, text, text) from public, anon, service_role;
grant execute on function public.admin_bulk_extend_manual(uuid[], integer, text, text, text) to authenticated;
revoke all on function public.admin_purge_unconfirmed(text, boolean, text, text) from public, anon, service_role;
grant execute on function public.admin_purge_unconfirmed(text, boolean, text, text) to authenticated;

revoke all on function public.admin_gdpr_export(uuid, text, text, text) from public, anon, service_role;
grant execute on function public.admin_gdpr_export(uuid, text, text, text) to authenticated;
revoke all on function public.admin_gdpr_delete_preflight(uuid) from public, anon, service_role;
grant execute on function public.admin_gdpr_delete_preflight(uuid) to authenticated;
revoke all on function public.admin_gdpr_delete(uuid, text, text, text, text) from public, anon, service_role;
grant execute on function public.admin_gdpr_delete(uuid, text, text, text, text) to authenticated;

$migration_sql$;

  -- Best effort: capture every sign-in (password, OAuth, email link) at the source.
  -- Some Supabase projects do not allow triggers on auth tables; the app-side
  -- login_event_record() then records password and callback sign-ins instead.
  begin
    execute 'drop trigger if exists login_events_capture on auth.sessions';
    execute 'create trigger login_events_capture after insert on auth.sessions '
         || 'for each row execute function public.login_events_from_session()';
  exception when insufficient_privilege or undefined_table or undefined_object then
    raise notice 'login_events: trigger on auth.sessions not created (%); app-side recording only.', sqlerrm;
  end;
end
$apply_migration$;
