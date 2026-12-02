-- Admin panel: insight.
--
--  * admin_account_extra(): everything about one account on one screen
--    (venues with usage, team, memberships, tickets, admin actions, Paddle ids).
--  * admin_global_search(): Ctrl+K search over accounts, venues, tickets and
--    Paddle ids (support+).
--  * paddle_webhook_failures: Paddle webhooks the app could not apply, so an
--    admin can re-sync the subscription from Paddle with one click.
--
-- Editor-safe: the whole body is ONE statement (a DO block that executes it),
-- so it applies completely or not at all. Re-runnable.
-- Requires 20270103120000_admin_ops.sql (login_events).
do $apply_migration$
begin
  execute $migration_sql$

-- =====================================================================
-- Account detail extras
-- =====================================================================
create or replace function public.admin_account_extra(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support');
  v_result jsonb;
begin
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    return null;
  end if;

  select jsonb_build_object(
    'venues', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'name', v.name, 'created_at', v.created_at,
        'recipes', (select count(*) from public.recipes r where r.venue_id = v.id),
        'ingredients', (select count(*) from public.ingredients i where i.venue_id = v.id))
        order by v.created_at), '[]'::jsonb)
      from public.venues v where v.owner_id = p_user_id),
    'team', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', x.user_id, 'name', x.name, 'email', x.email, 'role', x.role, 'joined', x.created_at)
        order by (x.role = 'owner') desc, x.created_at), '[]'::jsonb)
      from (
        select distinct on (wm.user_id) wm.user_id, wm.role, wm.created_at,
          nullif(btrim(p.full_name), '') as name, u.email
        from public.workspace_members wm
        join public.workspace_members own on own.workspace_id = wm.workspace_id
          and own.user_id = p_user_id and own.role = 'owner'
        left join public.profiles p on p.id = wm.user_id
        left join auth.users u on u.id = wm.user_id
        where wm.user_id <> p_user_id
        order by wm.user_id, wm.created_at
        limit 30) x),
    'member_of', (select coalesce(jsonb_agg(jsonb_build_object(
        'owner_id', o.user_id, 'owner', coalesce(nullif(btrim(op.full_name), ''), ou.email), 'role', wm.role)
        order by wm.created_at), '[]'::jsonb)
      from public.workspace_members wm
      join public.workspace_members o on o.workspace_id = wm.workspace_id and o.role = 'owner'
      left join public.profiles op on op.id = o.user_id
      left join auth.users ou on ou.id = o.user_id
      where wm.user_id = p_user_id and wm.role <> 'owner' and o.user_id <> p_user_id),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'subject', t.subject, 'status', t.status, 'updated_at', t.updated_at)
        order by t.updated_at desc), '[]'::jsonb)
      from (select * from public.support_tickets t where t.user_id = p_user_id
            order by t.updated_at desc limit 8) t),
    'tickets_total', (select count(*) from public.support_tickets t where t.user_id = p_user_id),
    'audit', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'at', l.occurred_at, 'actor', l.actor_name, 'action', l.action,
        'summary', l.summary, 'dangerous', l.dangerous)
        order by l.occurred_at desc), '[]'::jsonb)
      from (select * from public.admin_audit_log l where l.target_id = p_user_id::text
            order by l.occurred_at desc, l.id desc limit 8) l),
    'last_login', (select jsonb_build_object('at', e.occurred_at, 'ip', host(e.ip))
      from public.login_events e where e.user_id = p_user_id order by e.occurred_at desc limit 1),
    'logins_30d', (select count(*) from public.login_events e
      where e.user_id = p_user_id and e.occurred_at >= now() - interval '30 days'),
    'paddle', jsonb_build_object(
      'customer_id', (select p.paddle_customer_id from public.profiles p where p.id = p_user_id),
      'subscription_id', (select s.paddle_subscription_id from public.subscriptions s
        where s.user_id = p_user_id and s.paddle_subscription_id is not null
        order by (s.status in ('active', 'trialing', 'past_due')) desc, s.updated_at desc limit 1),
      'open_failures', (select count(*) from public.paddle_webhook_failures f
        where f.resolved_at is null and f.user_id = p_user_id))
  ) into v_result;
  return v_result;
end
$fn$;

-- =====================================================================
-- Global search (Ctrl+K)
-- =====================================================================
create or replace function public.admin_global_search(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support');
  v_q text := btrim(coalesce(p_q, ''));
  v_pattern text;
  v_result jsonb;
begin
  if char_length(v_q) < 2 then
    return jsonb_build_object('users', '[]'::jsonb, 'venues', '[]'::jsonb, 'tickets', '[]'::jsonb);
  end if;
  v_q := left(v_q, 100);
  v_pattern := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  select jsonb_build_object(
    'users', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'email', x.email, 'status', public.admin_account_status(x.id))
        order by x.rank, x.created_at desc), '[]'::jsonb)
      from (
        select p.id, nullif(btrim(p.full_name), '') as name, u.email::text as email, p.created_at,
          case when lower(u.email) = lower(v_q) or p.id::text = lower(v_q) then 0
               when lower(u.email) like lower(v_q) || '%' then 1 else 2 end as rank
        from public.profiles p
        join auth.users u on u.id = p.id
        where u.email ilike v_pattern
           or p.full_name ilike v_pattern
           or p.id::text = lower(v_q)
           or p.paddle_customer_id = v_q
           or exists (select 1 from public.subscriptions s
             where s.user_id = p.id and s.paddle_subscription_id = v_q)
        order by rank, p.created_at desc
        limit 6) x),
    'venues', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'owner_id', x.owner_id, 'owner', x.owner) order by x.name), '[]'::jsonb)
      from (
        select v.id, v.name, v.owner_id, coalesce(nullif(btrim(p.full_name), ''), u.email::text) as owner
        from public.venues v
        left join public.profiles p on p.id = v.owner_id
        left join auth.users u on u.id = v.owner_id
        where v.name ilike v_pattern
        order by v.name
        limit 6) x),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'subject', x.subject, 'status', x.status, 'email', x.email, 'updated_at', x.updated_at)
        order by x.updated_at desc), '[]'::jsonb)
      from (
        select t.id, t.subject, t.status, u.email::text as email, t.updated_at
        from public.support_tickets t
        left join auth.users u on u.id = t.user_id
        where t.subject ilike v_pattern
           or u.email ilike v_pattern
           or (char_length(v_q) >= 6 and left(t.id::text, char_length(v_q)) = lower(v_q))
        order by t.updated_at desc
        limit 6) x)
  ) into v_result;
  return v_result;
end
$fn$;

-- =====================================================================
-- Paddle webhook failures
-- =====================================================================
create table if not exists public.paddle_webhook_failures (
  event_id text primary key check (char_length(event_id) between 1 and 100),
  event_type text not null check (char_length(event_type) between 1 and 100),
  occurred_at timestamptz not null,
  subscription_id text check (subscription_id is null or char_length(subscription_id) <= 100),
  customer_id text check (customer_id is null or char_length(customer_id) <= 100),
  user_id uuid references auth.users (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 60),
  attempts integer not null default 1,
  first_failed_at timestamptz not null default now(),
  last_failed_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid,
  resolution text check (resolution is null or char_length(resolution) <= 60)
);
create index if not exists paddle_webhook_failures_open_idx
  on public.paddle_webhook_failures (last_failed_at desc) where resolved_at is null;
alter table public.paddle_webhook_failures enable row level security;
revoke all on public.paddle_webhook_failures from public, anon, authenticated;
grant select, insert, update, delete on public.paddle_webhook_failures to service_role;

-- Called by the webhook route (service_role) when an event is not applied.
create or replace function public.paddle_webhook_failure_record(
  p_event_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_subscription_id text,
  p_customer_id text,
  p_user_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user uuid := p_user_id;
begin
  if v_user is not null and not exists (select 1 from auth.users u where u.id = v_user) then
    v_user := null;
  end if;
  if v_user is null and p_customer_id is not null then
    select p.id into v_user from public.profiles p where p.paddle_customer_id = p_customer_id limit 1;
  end if;
  insert into public.paddle_webhook_failures as f
    (event_id, event_type, occurred_at, subscription_id, customer_id, user_id, reason)
  values (left(p_event_id, 100), left(p_event_type, 100), p_occurred_at, left(p_subscription_id, 100),
          left(p_customer_id, 100), v_user, left(coalesce(nullif(btrim(p_reason), ''), 'error'), 60))
  on conflict (event_id) do update
    set attempts = f.attempts + 1,
        last_failed_at = now(),
        reason = excluded.reason,
        user_id = coalesce(f.user_id, excluded.user_id)
    where f.resolved_at is null;
  delete from public.paddle_webhook_failures f
  where f.resolved_at is not null and f.resolved_at < now() - interval '90 days';
end
$fn$;

-- Called by the webhook route (service_role) after an event applied: Paddle's
-- own retry fixed it.
create or replace function public.paddle_webhook_failure_clear(p_event_id text)
returns void
language sql
security definer
set search_path = ''
as $fn$
  update public.paddle_webhook_failures
     set resolved_at = now(), resolution = 'paddle_retry'
   where event_id = p_event_id and resolved_at is null;
$fn$;

create or replace function public.admin_paddle_failures(p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support');
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  return jsonb_build_object(
    'open', (select count(*) from public.paddle_webhook_failures f where f.resolved_at is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
        'event_id', x.event_id, 'event_type', x.event_type, 'occurred_at', x.occurred_at,
        'subscription_id', x.subscription_id, 'customer_id', x.customer_id,
        'user_id', x.user_id, 'email', x.email, 'reason', x.reason, 'attempts', x.attempts,
        'first_failed_at', x.first_failed_at, 'last_failed_at', x.last_failed_at,
        'resolved_at', x.resolved_at, 'resolution', x.resolution)
        order by x.resolved_at is null desc, x.last_failed_at desc), '[]'::jsonb)
      from (
        select f.*, u.email::text as email
        from public.paddle_webhook_failures f
        left join auth.users u on u.id = f.user_id
        where f.resolved_at is null or f.resolved_at >= now() - interval '7 days'
        order by f.resolved_at is null desc, f.last_failed_at desc
        limit v_limit) x)
  );
end
$fn$;

-- Admin marks a failure handled: 'retried' after a successful re-sync from
-- Paddle (done by the app with service_role), or 'dismissed' with a reason.
create or replace function public.admin_paddle_failure_resolve(
  p_event_id text,
  p_resolution text,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support', true);
  v_row public.paddle_webhook_failures;
begin
  if p_resolution not in ('retried', 'dismissed') then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  update public.paddle_webhook_failures f
     set resolved_at = now(), resolved_by = auth.uid(), resolution = p_resolution
   where f.event_id = p_event_id and f.resolved_at is null
  returning * into v_row;
  if v_row.event_id is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write(
    case when p_resolution = 'retried' then 'billing.webhook_retry' else 'billing.webhook_dismiss' end,
    case when p_resolution = 'retried'
      then 'Ponovo obrađen Paddle događaj · ' || v_row.event_type
      else 'Zanemaren Paddle događaj · ' || v_row.event_type end,
    coalesce(nullif(btrim(p_reason), ''), 'Ponovna obrada iz panela'),
    'user', v_row.user_id::text, null, p_ip, p_user_agent,
    jsonb_build_object('event_id', v_row.event_id, 'subscription_id', v_row.subscription_id,
      'reason', v_row.reason, 'attempts', v_row.attempts),
    p_resolution = 'dismissed');
end
$fn$;

-- =====================================================================
-- Grants
-- =====================================================================
revoke all on function public.admin_account_extra(uuid) from public, anon, service_role;
grant execute on function public.admin_account_extra(uuid) to authenticated;
revoke all on function public.admin_global_search(text) from public, anon, service_role;
grant execute on function public.admin_global_search(text) to authenticated;

revoke all on function public.paddle_webhook_failure_record(text, text, timestamptz, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.paddle_webhook_failure_record(text, text, timestamptz, text, text, uuid, text) to service_role;
revoke all on function public.paddle_webhook_failure_clear(text) from public, anon, authenticated;
grant execute on function public.paddle_webhook_failure_clear(text) to service_role;

revoke all on function public.admin_paddle_failures(integer) from public, anon, service_role;
grant execute on function public.admin_paddle_failures(integer) to authenticated;
revoke all on function public.admin_paddle_failure_resolve(text, text, text, text, text) from public, anon, service_role;
grant execute on function public.admin_paddle_failure_resolve(text, text, text, text, text) to authenticated;

  $migration_sql$;
end
$apply_migration$;
