-- Admin panel loaders and mutations (definer RPCs, role + aal2 + step-up checks).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Admin panel RPCs. Every function calls public.admin_require(min, fresh)
-- first: role from app_admins (never from the client), aal2 session, and a
-- TOTP verification in the last 5 minutes for dangerous actions.
-- Reader-facing loaders return aggregates only (no names, emails, venues).
-- =====================================================================

-- Indexes used by the loaders.
create index if not exists profiles_created_at_idx on public.profiles (created_at);
create index if not exists subscriptions_status_plan_price_idx on public.subscriptions (status, plan_key, price_id);
create index if not exists workspace_members_workspace_user_idx on public.workspace_members (workspace_id, user_id);
create index if not exists venues_owner_created_idx on public.venues (owner_id, created_at);

-- Who am I (no aal2 required; used to route to enrollment). Own data only.
create or replace function public.admin_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.app_admin_role();
begin
  if auth.uid() is null or v_role is null then
    return jsonb_build_object('role', null);
  end if;
  return jsonb_build_object(
    'role', v_role,
    'name', public.admin_actor_name(auth.uid()),
    'email', (select u.email from auth.users u where u.id = auth.uid()),
    'aal2', public.admin_jwt_is_aal2()
  );
end
$fn$;

-- Venue label for an account: "{first venue}" or "{first venue} · {n} lokala".
create or replace function public.admin_account_venue_label(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when count(*) = 0 then null
    when count(*) = 1 then min(v.name)
    else (array_agg(v.name order by v.created_at, v.id))[1] || ' · ' || count(*) || ' lokala'
  end
  from public.venues v
  where v.owner_id = p_user_id
$fn$;

-- Active venues (binding): a member (or the owner) signed in within 7 days.
create or replace function public.admin_active_venue_count(p_since timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $fn$
  select count(distinct v.id)
  from public.venues v
  where exists (
    select 1
    from auth.users u
    where u.last_sign_in_at >= p_since
      and (
        exists (
          select 1 from public.workspace_members wm
          where wm.workspace_id = v.workspace_id and wm.user_id = u.id
        )
        or v.owner_id = u.id
      )
  )
$fn$;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('reader');
  v_support boolean := public.app_admin_rank(v_role) >= 2;
  v_today date := (now() at time zone 'Europe/Belgrade')::date;
  v_month_base timestamptz := (date_trunc('month', (now() at time zone 'Europe/Belgrade')) - interval '1 month') at time zone 'Europe/Belgrade';
  v_settings jsonb;
  v_result jsonb;
begin
  v_settings := public.app_public_settings();

  with total as (select count(*) as n from public.profiles),
  series as (
    select d::date as day,
      (select count(*) from public.profiles p
        where (p.created_at at time zone 'Europe/Belgrade')::date = d::date) as registrations,
      -- last_sign_in_at keeps only the latest sign-in, so this daily line is a
      -- lower bound for days before each user's current last login.
      (select count(distinct v.id) from public.venues v
        where exists (
          select 1 from auth.users u
          where (u.last_sign_in_at at time zone 'Europe/Belgrade')::date = d::date
            and (exists (select 1 from public.workspace_members wm
                          where wm.workspace_id = v.workspace_id and wm.user_id = u.id)
                 or v.owner_id = u.id))) as active_venues
    from generate_series(v_today - 29, v_today, interval '1 day') d
  ),
  manual_active as (
    select m.user_id, m.plan, m.ends_at from public.manual_entitlements m
    where m.revoked_at is null and m.starts_at <= now() and (m.ends_at is null or m.ends_at > now())
  ),
  paddle_active as (
    select distinct on (s.user_id) s.user_id, s.plan_key
    from public.subscriptions s
    where s.status in ('active', 'trialing') and s.plan_key <> 'free'
    order by s.user_id, s.updated_at desc
  ),
  expired_manual as (
    select m.user_id, m.ends_at from public.manual_entitlements m
    where m.revoked_at is null and m.ends_at <= now() and m.ends_at > now() - interval '30 days'
      and not exists (select 1 from manual_active a where a.user_id = m.user_id)
  )
  select jsonb_build_object(
    'role', v_role,
    'now', now(),
    'settings', v_settings || jsonb_build_object(
      'maintenance_auto_off_at', (select s.maintenance_auto_off_at from public.app_settings s where s.id),
      'maintenance_last_on_at', (select s.maintenance_last_on_at from public.app_settings s where s.id),
      'maintenance_last_off_at', (select s.maintenance_last_off_at from public.app_settings s where s.id),
      'maintenance_last_by', case when v_support then (select s.maintenance_last_by from public.app_settings s where s.id) else null end
    ),
    'last_changes', case when v_support then (
      select coalesce(jsonb_object_agg(x.action, jsonb_build_object(
        'at', x.occurred_at, 'by', x.actor_name, 'reason', x.reason)), '{}'::jsonb)
      from (
        select distinct on (l.action) l.action, l.occurred_at, l.actor_name, l.reason
        from public.admin_audit_log l
        where l.action in ('settings.login_off', 'settings.signup_off', 'settings.confirmation_off', 'settings.maintenance_on')
        order by l.action, l.occurred_at desc
      ) x) else null end,
    'kpis', jsonb_build_object(
      'total_users', (select n from total),
      'new_30d', (select count(*) from public.profiles p where p.created_at >= now() - interval '30 days'),
      'new_today', (select registrations from series where day = v_today),
      'new_7d', (select coalesce(sum(registrations), 0) from series where day > v_today - 7),
      'venues_total', (select count(*) from public.venues),
      'active_venues_7d', public.admin_active_venue_count(now() - interval '7 days')
    ),
    'series', (select jsonb_agg(jsonb_build_object('day', day, 'registrations', registrations,
      'active_venues', active_venues) order by day) from series),
    'subscriptions', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id,
        'status', g.status, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, s.status, count(*) as n from public.subscriptions s
            where s.status in ('active', 'trialing', 'past_due') group by 1, 2, 3) g),
    -- Approximation for the MoM delta: subscriptions that existed and were not
    -- canceled on the first day of the previous month (current price_id).
    'subscriptions_base', jsonb_build_object('at', v_month_base, 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, count(*) as n from public.subscriptions s
            where s.created_at <= v_month_base
              and (s.canceled_at is null or s.canceled_at > v_month_base)
              and s.plan_key <> 'free'
            group by 1, 2) g)),
    'plan_mix', jsonb_build_object(
      'paddle', (select coalesce(jsonb_object_agg(x.plan_key, x.n), '{}'::jsonb) from (
        select p.plan_key, count(*) as n from paddle_active p
        where not exists (select 1 from manual_active m where m.user_id = p.user_id) group by 1) x),
      'manual', (select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb) from (
        select m.plan, count(*) as n from manual_active m group by 1) x)
    ),
    'attention', jsonb_build_object(
      'manual_expired', (select count(*) from expired_manual),
      'manual_expired_example', case when v_support then (
        select jsonb_build_object('label', public.admin_account_venue_label(e.user_id), 'ended_at', e.ends_at)
        from expired_manual e order by e.ends_at desc limit 1) else null end,
      'manual_expiring_7d', (select count(*) from manual_active m where m.ends_at <= now() + interval '7 days'),
      'failed_payments', (select count(*) from public.subscriptions s where s.status = 'past_due'),
      'failed_oldest_at', (select min(coalesce(s.paddle_event_at, s.updated_at)) from public.subscriptions s where s.status = 'past_due'),
      'unconfirmed_48h', (select count(*) from auth.users u
        where u.email_confirmed_at is null and u.created_at < now() - interval '48 hours'
          and coalesce(u.is_anonymous, false) = false)
    ),
    'recent_actions', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'summary', l.summary,
        'actor', l.actor_name, 'at', l.occurred_at, 'dangerous', l.dangerous) order by l.occurred_at desc), '[]'::jsonb)
      from (select * from public.admin_audit_log order by occurred_at desc limit 4) l) else null end
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_paketi()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('reader');
  v_support boolean := public.app_admin_rank(v_role) >= 2;
begin
  return jsonb_build_object(
    'role', v_role,
    'total_users', (select count(*) from public.profiles),
    'subscriptions', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id,
        'status', g.status, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, s.status, count(*) as n from public.subscriptions s
            where s.status in ('active', 'trialing', 'past_due') group by 1, 2, 3) g),
    'paid_accounts', (select count(distinct s.user_id) from public.subscriptions s
      where s.status in ('active', 'trialing') and s.plan_key <> 'free'),
    'manual', (select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb) from (
      select m.plan, count(*) as n from public.manual_entitlements m
      where m.revoked_at is null and m.starts_at <= now() and (m.ends_at is null or m.ends_at > now())
      group by 1) x),
    'manual_expiring_14d', (select count(*) from public.manual_entitlements m
      where m.revoked_at is null and m.starts_at <= now() and m.ends_at > now() and m.ends_at <= now() + interval '14 days'),
    'failed', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', s.user_id, 'label', coalesce(public.admin_account_venue_label(s.user_id), public.admin_actor_name(s.user_id)),
        'plan', s.plan_key, 'price_id', s.price_id, 'since', coalesce(s.paddle_event_at, s.updated_at))
        order by coalesce(s.paddle_event_at, s.updated_at)), '[]'::jsonb)
      from public.subscriptions s where s.status = 'past_due')
    else null end,
    'failed_rows', (select count(*) from public.subscriptions s where s.status = 'past_due'),
    'failed_price_ids', (select coalesce(jsonb_agg(jsonb_build_object('plan', s.plan_key, 'price_id', s.price_id)), '[]'::jsonb)
      from public.subscriptions s where s.status = 'past_due'),
    'expiring', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'label', coalesce(public.admin_account_venue_label(m.user_id), public.admin_actor_name(m.user_id)),
        'plan', m.plan, 'ends_at', m.ends_at,
        'granted_by', case when m.granted_by is null then 'Sistem' else public.admin_actor_name(m.granted_by) end)
        order by m.ends_at), '[]'::jsonb)
      from public.manual_entitlements m
      where m.revoked_at is null and m.ends_at is not null
        and m.ends_at <= now() + interval '60 days' and m.ends_at > now() - interval '30 days'
        and not exists (
          select 1 from public.manual_entitlements a
          where a.user_id = m.user_id and a.id <> m.id and a.revoked_at is null
            and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
            and m.ends_at <= now()))
    else null end
  );
end
$fn$;

create or replace function public.admin_account_status(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when exists (select 1 from public.account_suspensions s where s.user_id = p_user_id and s.lifted_at is null) then 'suspended'
    when exists (select 1 from public.subscriptions s where s.user_id = p_user_id and s.status = 'past_due') then 'past_due'
    when exists (select 1 from public.manual_entitlements m where m.user_id = p_user_id and m.revoked_at is null
                   and m.ends_at <= now() and m.ends_at > now() - interval '30 days')
         and public.active_manual_entitlement(p_user_id) is null then 'manual_expired'
    when exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is null) then 'unconfirmed'
    else 'active'
  end
$fn$;

create or replace function public.admin_list_accounts(
  p_search text default null,
  p_plan text default null,
  p_source text default null,
  p_status text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
  v_unfiltered boolean;
begin
  perform public.admin_require('support');
  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(left(v_search, 100), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  -- Without plan/source/status filters, paginate first and only enrich the
  -- page (the entitlement merge per row is the expensive part).
  v_unfiltered := p_plan is null and p_source is null and p_status is null;
  with base_all as (
    select p.id, p.full_name, u.email, p.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where v_pattern is null
       or p.full_name ilike v_pattern
       or u.email ilike v_pattern
       or exists (select 1 from public.venues v where v.owner_id = p.id and v.name ilike v_pattern)
  ),
  base as (
    select * from base_all
    where not v_unfiltered
    union all
    select * from (select * from base_all where v_unfiltered
                   order by created_at desc, id limit v_limit offset v_offset) q
  ),
  enriched as (
    select b.*,
      ent.plan as plan,
      (ent.subscription).price_id as price_id,
      (ent.subscription).status as sub_status,
      public.active_manual_entitlement(b.id) as manual,
      public.admin_account_status(b.id) as status
    from base b
    left join lateral public.billing_entitlement_row(b.id) ent on true
  ),
  filtered as (
    select e.*,
      case when (e.manual).id is not null then 'manual'
           when e.sub_status in ('active', 'trialing', 'past_due') and coalesce(e.plan, 'free') <> 'free' then 'paddle'
           else 'free' end as source
    from enriched e
    where (p_plan is null or coalesce(e.plan, 'free') = p_plan)
      and (p_status is null or e.status = p_status)
  ),
  sourced as (
    select * from filtered f where p_source is null or f.source = p_source
  ),
  page as (
    select * from sourced
    order by created_at desc, id
    limit v_limit offset case when v_unfiltered then 0 else v_offset end
  )
  select jsonb_build_object(
    'total', case when v_unfiltered then (select count(*) from base_all) else (select count(*) from sourced) end,
    'venues_total', (select count(*) from public.venues),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', pg.id,
      'name', nullif(btrim(pg.full_name), ''),
      'email', pg.email,
      'venue', public.admin_account_venue_label(pg.id),
      'plan', coalesce(pg.plan, 'free'),
      'source', pg.source,
      'price_id', pg.price_id,
      'status', pg.status,
      'created_at', pg.created_at,
      'last_sign_in_at', pg.last_sign_in_at
    ) order by pg.created_at desc, pg.id) from page pg), '[]'::jsonb)
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_account_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support');
  v_workspace uuid;
  v_ent record;
  v_manual public.manual_entitlements;
  v_result jsonb;
begin
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    return null;
  end if;
  select wm.workspace_id into v_workspace from public.workspace_members wm
  where wm.user_id = p_user_id and wm.role = 'owner' order by wm.created_at, wm.workspace_id limit 1;
  select * into v_ent from public.billing_entitlement_row(p_user_id);
  v_manual := public.active_manual_entitlement(p_user_id);

  select jsonb_build_object(
    'role', v_role,
    'user_id', p.id,
    'name', nullif(btrim(p.full_name), ''),
    'email', u.email,
    'created_at', p.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'confirmation_sent_at', u.confirmation_sent_at,
    'providers', (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = p.id),
    'venue', public.admin_account_venue_label(p.id),
    'members', (select count(*) from public.workspace_members wm where wm.workspace_id = v_workspace),
    'plan', coalesce(v_ent.plan, 'free'),
    'member_limit', public.plan_member_limit(coalesce(v_ent.plan, 'free')),
    'status', public.admin_account_status(p.id),
    'manual', case when v_manual.id is null then null else jsonb_build_object(
      'plan', v_manual.plan, 'starts_at', v_manual.starts_at, 'ends_at', v_manual.ends_at) end,
    'manual_last_expired', (select jsonb_build_object('plan', m.plan, 'ends_at', m.ends_at)
      from public.manual_entitlements m where m.user_id = p.id and m.revoked_at is null and m.ends_at <= now()
      order by m.ends_at desc limit 1),
    'subscription', (select jsonb_build_object('plan', s.plan_key, 'status', s.status, 'price_id', s.price_id,
        'current_period_end', s.current_period_end, 'since', coalesce(s.paddle_event_at, s.updated_at),
        'cancel_at_period_end', s.cancel_at_period_end)
      from public.subscriptions s where s.user_id = p.id
      order by (s.status in ('active', 'trialing', 'past_due')) desc, s.updated_at desc limit 1),
    'suspension', (select jsonb_build_object('reason', s.reason, 'at', s.suspended_at)
      from public.account_suspensions s where s.user_id = p.id and s.lifted_at is null),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'author', n.author_name,
        'at', n.created_at) order by n.created_at desc), '[]'::jsonb)
      from public.admin_notes n where n.account_user_id = p.id),
    'is_admin', exists (select 1 from public.app_admins a where a.user_id = p.id)
  ) into v_result
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = p_user_id;
  return v_result;
end
$fn$;

create or replace function public.admin_list_audit(
  p_search text default null,
  p_actor uuid default null,
  p_action text default null,
  p_days integer default 30,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 3660);
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 5000);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
  v_result jsonb;
begin
  perform public.admin_require('support');
  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(left(v_search, 100), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  with f as (
    select * from public.admin_audit_log l
    where l.occurred_at >= now() - make_interval(days => v_days)
      and (p_actor is null or l.actor_id = p_actor)
      and (v_action is null or l.action like replace(replace(v_action, '%', ''), '_', '\_') || '%')
      and (v_pattern is null or l.summary ilike v_pattern or l.reason ilike v_pattern
           or coalesce(l.target_label, '') ilike v_pattern or l.actor_name ilike v_pattern)
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'at', x.occurred_at, 'actor_id', x.actor_id, 'actor', x.actor_name, 'actor_role', x.actor_role,
      'action', x.action, 'summary', x.summary, 'target_id', x.target_id, 'reason', x.reason,
      'ip', host(x.ip), 'dangerous', x.dangerous) order by x.occurred_at desc, x.id desc)
      from (select * from f order by occurred_at desc, id desc limit v_limit offset v_offset) x), '[]'::jsonb),
    'actors', (select coalesce(jsonb_agg(distinct jsonb_build_object('id', l.actor_id, 'name', l.actor_name)), '[]'::jsonb)
      from public.admin_audit_log l where l.actor_id is not null)
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_list_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  return jsonb_build_object(
    'me', auth.uid(),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', a.user_id, 'role', a.role, 'name', public.admin_actor_name(a.user_id), 'email', u.email,
      'last_sign_in_at', u.last_sign_in_at,
      'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id
                     and f.factor_type = 'totp' and f.status = 'verified'),
      'last_ip', (select host(l.ip) from public.admin_audit_log l where l.actor_id = a.user_id and l.ip is not null
                  order by l.occurred_at desc limit 1)
    ) order by public.app_admin_rank(a.role) desc, a.created_at), '[]'::jsonb)
    from public.app_admins a join auth.users u on u.id = a.user_id),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'email', i.email, 'role', i.role, 'created_at', i.created_at, 'expires_at', i.expires_at)
      order by i.created_at desc), '[]'::jsonb)
    from public.admin_invites i where i.accepted_at is null and i.revoked_at is null and i.expires_at > now())
  );
end
$fn$;

-- ---------------------------------------------------------------------
-- Mutations
-- ---------------------------------------------------------------------
create or replace function public.admin_set_access(
  p_key text,
  p_enabled boolean,
  p_reason text,
  p_hours integer default null,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_dangerous boolean := not coalesce(p_enabled, true);
  v_action text;
  v_summary text;
  v_resume timestamptz;
begin
  if p_key not in ('login', 'signup', 'confirmation') or p_enabled is null then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  perform public.admin_require('owner', v_dangerous);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_key = 'login' then
    update public.app_settings set login_enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id;
    v_action := case when p_enabled then 'settings.login_on' else 'settings.login_off' end;
    v_summary := case when p_enabled then 'Uključio prijavu' else 'Isključio prijavu' end;
  elsif p_key = 'signup' then
    update public.app_settings set signup_enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id;
    v_action := case when p_enabled then 'settings.signup_on' else 'settings.signup_off' end;
    v_summary := case when p_enabled then 'Uključio registraciju' else 'Isključio registraciju' end;
  else
    if not p_enabled then
      if p_hours is null or p_hours not in (1, 6, 24) then
        raise exception 'ADMIN_INVALID_DURATION' using errcode = '22023';
      end if;
      v_resume := now() + make_interval(hours => p_hours);
    end if;
    update public.app_settings
    set email_confirmation_required = p_enabled,
        email_confirmation_resume_at = v_resume,
        updated_at = now(), updated_by = auth.uid()
    where id;
    v_action := case when p_enabled then 'settings.confirmation_on' else 'settings.confirmation_off' end;
    v_summary := case when p_enabled then 'Uključio potvrdu emaila'
      else 'Privremeno isključio potvrdu emaila (' || p_hours || ' h)' end;
  end if;
  perform public.admin_audit_write(v_action, v_summary, p_reason, 'settings', p_key, null,
    p_ip, p_user_agent, jsonb_build_object('enabled', p_enabled, 'hours', p_hours), v_dangerous);
  return public.app_public_settings();
end
$fn$;

create or replace function public.admin_set_maintenance(
  p_enabled boolean,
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
  v_auto timestamptz;
begin
  if p_enabled is null then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  perform public.admin_require('owner', p_enabled);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select s.maintenance_auto_off_at into v_auto from public.app_settings s where s.id;
  if p_enabled and (v_auto is null or v_auto <= now()) then
    raise exception 'ADMIN_AUTO_OFF_REQUIRED' using errcode = '22023';
  end if;
  update public.app_settings
  set maintenance_enabled = p_enabled,
      maintenance_last_on_at = case when p_enabled then now() else maintenance_last_on_at end,
      maintenance_last_off_at = case when p_enabled then maintenance_last_off_at else now() end,
      maintenance_last_by = public.admin_actor_name(auth.uid()),
      updated_at = now(), updated_by = auth.uid()
  where id;
  perform public.admin_audit_write(
    case when p_enabled then 'settings.maintenance_on' else 'settings.maintenance_off' end,
    case when p_enabled then 'Uključio održavanje (auto-isključenje ' ||
      to_char(v_auto at time zone 'Europe/Belgrade', 'HH24:MI') || ')' else 'Isključio održavanje' end,
    p_reason, 'settings', 'maintenance', null, p_ip, p_user_agent,
    jsonb_build_object('enabled', p_enabled, 'auto_off_at', v_auto), p_enabled);
  return public.app_public_settings();
end
$fn$;

create or replace function public.admin_save_maintenance_message(
  p_title text,
  p_message text,
  p_eta timestamptz,
  p_auto_off_at timestamptz,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  if char_length(coalesce(p_title, '')) > 80 or char_length(coalesce(p_message, '')) > 240 then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if p_auto_off_at is not null and p_auto_off_at <= now() then
    raise exception 'ADMIN_AUTO_OFF_PAST' using errcode = '22023';
  end if;
  update public.app_settings
  set maintenance_title = btrim(coalesce(p_title, '')),
      maintenance_message = btrim(coalesce(p_message, '')),
      maintenance_eta = p_eta,
      maintenance_auto_off_at = p_auto_off_at,
      updated_at = now(), updated_by = auth.uid()
  where id;
  perform public.admin_audit_write('settings.maintenance_message', 'Sačuvao poruku održavanja', p_reason,
    'settings', 'maintenance', null, p_ip, p_user_agent,
    jsonb_build_object('eta', p_eta, 'auto_off_at', p_auto_off_at), false);
end
$fn$;

create or replace function public.admin_save_banner(
  p_id uuid,
  p_body text,
  p_kind text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_plans text[],
  p_link text,
  p_schedule boolean,
  p_reason text,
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
  v_status text := case when coalesce(p_schedule, false) then 'scheduled' else 'draft' end;
begin
  perform public.admin_require('owner');
  if p_id is null then
    insert into public.admin_banners (body, kind, starts_at, ends_at, target_plans, link_url, status, created_by)
    values (btrim(p_body), p_kind, p_starts_at, p_ends_at, p_plans, nullif(btrim(coalesce(p_link, '')), ''), v_status, auth.uid())
    returning id into v_id;
  else
    update public.admin_banners
    set body = btrim(p_body), kind = p_kind, starts_at = p_starts_at, ends_at = p_ends_at,
        target_plans = p_plans, link_url = nullif(btrim(coalesce(p_link, '')), ''), status = v_status,
        updated_at = now()
    where id = p_id and status <> 'ended'
    returning id into v_id;
    if v_id is null then
      raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
    end if;
  end if;
  perform public.admin_audit_write(
    case when v_status = 'scheduled' then 'banner.schedule' else 'banner.draft' end,
    case when v_status = 'scheduled' then 'Zakazao baner · ' else 'Sačuvao nacrt banera · ' end || left(btrim(p_body), 60),
    p_reason, 'banner', v_id::text, left(btrim(p_body), 60), p_ip, p_user_agent,
    jsonb_build_object('plans', p_plans, 'starts_at', p_starts_at, 'ends_at', p_ends_at), false);
  return v_id;
end
$fn$;

create or replace function public.admin_end_banner(
  p_id uuid,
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
  v_body text;
begin
  perform public.admin_require('owner');
  update public.admin_banners set status = 'ended', updated_at = now()
  where id = p_id and status <> 'ended' returning body into v_body;
  if v_body is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write('banner.end', 'Završio baner · ' || left(v_body, 60), p_reason,
    'banner', p_id::text, left(v_body, 60), p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

create or replace function public.admin_list_banners()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  return jsonb_build_object(
    'banners', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'body', b.body, 'kind', b.kind, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
      'plans', b.target_plans, 'link', b.link_url, 'status', b.status) order by b.starts_at), '[]'::jsonb)
      from public.admin_banners b where b.status <> 'ended' and b.ends_at > now()),
    'audience', (
      select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb)
      from (select coalesce(e.plan, 'free') as plan, count(*) as n
            from public.profiles p left join lateral public.billing_entitlement_row(p.id) e on true
            group by 1) x)
  );
end
$fn$;

create or replace function public.admin_add_note(
  p_user_id uuid,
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
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  insert into public.admin_notes (account_user_id, body, author_id, author_name)
  values (p_user_id, btrim(p_body), auth.uid(), public.admin_actor_name(auth.uid()))
  returning id into v_id;
  perform public.admin_audit_write('user.note', 'Dodao internu belešku · ' || public.admin_actor_name(p_user_id),
    'Interna beleška', 'user', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('note_id', v_id), false);
  return v_id;
end
$fn$;

-- Suspension: owner and support (binding). Returns the user ids the server
-- must ban in Supabase Auth (admins are never banned through this path).
create or replace function public.admin_suspend_account(
  p_user_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_members uuid[];
  v_label text;
begin
  perform public.admin_require('support', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_SUSPEND' using errcode = '42501';
  end if;
  if exists (select 1 from public.app_admins a where a.user_id = p_user_id) then
    raise exception 'ADMIN_TARGET_IS_ADMIN' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct mem.user_id), '{}') into v_members
  from public.workspace_members own
  join public.workspace_members mem on mem.workspace_id = own.workspace_id
  where own.user_id = p_user_id and own.role = 'owner'
    and not exists (select 1 from public.app_admins a where a.user_id = mem.user_id);
  v_members := array(select distinct x from unnest(v_members || p_user_id) x);
  insert into public.account_suspensions (user_id, reason, member_ids, suspended_by)
  values (p_user_id, btrim(p_reason), v_members, auth.uid());
  -- Revoke refresh tokens / sessions where the platform allows it; the Auth
  -- ban and the access-token hook enforce the rest.
  begin
    delete from auth.sessions where user_id = any (v_members);
  exception when insufficient_privilege or undefined_table then
    null;
  end;
  v_label := coalesce(public.admin_account_venue_label(p_user_id), public.admin_actor_name(p_user_id));
  perform public.admin_audit_write('user.suspend', 'Suspendovao nalog · ' || public.admin_actor_name(p_user_id),
    p_reason, 'user', p_user_id::text, v_label, p_ip, p_user_agent,
    jsonb_build_object('members', cardinality(v_members)), true);
  return v_members;
end
$fn$;

-- Unsuspend (§18 default, needs confirmation): owner and support, reason + audit.
create or replace function public.admin_lift_suspension(
  p_user_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_members uuid[];
  v_free uuid[];
begin
  perform public.admin_require('support');
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  update public.account_suspensions
  set lifted_at = now(), lifted_by = auth.uid(), lift_reason = btrim(p_reason)
  where user_id = p_user_id and lifted_at is null
  returning member_ids into v_members;
  if v_members is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(m), '{}') into v_free
  from unnest(v_members) m
  where not public.is_user_suspended(m);
  perform public.admin_audit_write('user.unsuspend', 'Ukinuo suspenziju · ' || public.admin_actor_name(p_user_id),
    p_reason, 'user', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('members', cardinality(v_free)), false);
  return v_free;
end
$fn$;

-- Manual plan (binding precedence). 'free' revokes the active grant (§18 default).
create or replace function public.admin_grant_manual(
  p_user_id uuid,
  p_plan text,
  p_ends_at timestamptz,
  p_reason text,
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
  v_label text;
  v_plan_name text;
begin
  perform public.admin_require('support', true);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_plan not in ('free', 'starter', 'pro', 'team', 'business') then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'ADMIN_INVALID_DURATION' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_label := public.admin_actor_name(p_user_id);
  perform pg_advisory_xact_lock(hashtext('manual_entitlements:' || p_user_id::text));
  -- Close the current and any future grant; history stays.
  update public.manual_entitlements
  set revoked_at = now(), revoked_by = auth.uid(),
      revoke_reason = case when p_plan = 'free' then btrim(p_reason) else 'Zamenjen novim ručnim paketom' end
  where user_id = p_user_id and revoked_at is null and (ends_at is null or ends_at > now());

  if p_plan = 'free' then
    perform public.admin_audit_write('user.manual_revoke', 'Ukinuo ručni paket · ' || v_label, p_reason,
      'user', p_user_id::text, v_label, p_ip, p_user_agent, '{}'::jsonb, false);
    return null;
  end if;

  insert into public.manual_entitlements (user_id, plan, starts_at, ends_at, reason, granted_by, source)
  values (p_user_id, p_plan, now(), p_ends_at, btrim(p_reason), auth.uid(), 'admin')
  returning id into v_id;
  v_plan_name := initcap(p_plan);
  perform public.admin_audit_write('user.manual_grant',
    'Dodelio ' || v_plan_name || ' (ručno) · ' || v_label, p_reason, 'user', p_user_id::text, v_label,
    p_ip, p_user_agent, jsonb_build_object('plan', p_plan, 'ends_at', p_ends_at, 'grant_id', v_id), false);
  return v_id;
end
$fn$;

create or replace function public.admin_create_invite(
  p_email text,
  p_role text,
  p_token_hash text,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  perform public.admin_require('owner', true);
  if p_role not in ('support', 'reader') then
    raise exception 'ADMIN_INVALID_ROLE' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if exists (select 1 from public.app_admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'ADMIN_ALREADY_ADMIN' using errcode = '23505';
  end if;
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where email = v_email and accepted_at is null and revoked_at is null;
  insert into public.admin_invites (email, role, token_hash, expires_at, invited_by)
  values (v_email, p_role, p_token_hash, now() + interval '7 days', auth.uid())
  returning id into v_id;
  perform public.admin_audit_write('admin.invite', 'Pozvao admina · ' || v_email, p_reason, 'admin_invite',
    v_id::text, v_email, p_ip, p_user_agent, jsonb_build_object('role', p_role), true);
  return v_id;
end
$fn$;

create or replace function public.admin_revoke_invite(
  p_id uuid,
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
  v_email text;
begin
  perform public.admin_require('owner');
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where id = p_id and accepted_at is null and revoked_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write('admin.invite_revoke', 'Povukao poziv · ' || v_email, p_reason,
    'admin_invite', p_id::text, v_email, p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

-- Accept an invite for yourself. Requires the signed-in email to match.
create or replace function public.admin_accept_invite(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_inv public.admin_invites;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'ADMIN_UNAUTHORIZED' using errcode = '42501';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  -- L1: only a confirmed e-mail may accept (the invite is bound to the address).
  select lower(u.email) into v_email from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  select * into v_inv from public.admin_invites i
  where i.token_hash = p_token_hash and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  for update;
  if v_inv.id is null or v_inv.email <> v_email then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from public.app_admins a where a.user_id = auth.uid()) then
    raise exception 'ADMIN_ALREADY_ADMIN' using errcode = '23505';
  end if;
  insert into public.app_admins (user_id, role, created_by) values (auth.uid(), v_inv.role, v_inv.invited_by);
  update public.admin_invites set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  perform public.admin_audit_write('admin.invite_accept', 'Prihvatio poziv za admina', 'Prihvaćen poziv',
    'admin', auth.uid()::text, v_email, null, null, jsonb_build_object('role', v_inv.role), false);
  return v_inv.role;
end
$fn$;

create or replace function public.admin_set_role(
  p_user_id uuid,
  p_role text,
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
  v_old text;
  v_revoked integer := 0;
begin
  perform public.admin_require('owner', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_ROLE_CHANGE' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'support', 'reader') then
    raise exception 'ADMIN_INVALID_ROLE' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select role into v_old from public.app_admins where user_id = p_user_id for update;
  if v_old is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_old = p_role then
    return;
  end if;
  update public.app_admins set role = p_role where user_id = p_user_id;
  -- L2: only owners invite; a demoted owner's pending invites are revoked.
  if p_role <> 'owner' then
    update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
    where invited_by = p_user_id and accepted_at is null and revoked_at is null;
    get diagnostics v_revoked = row_count;
  end if;
  perform public.admin_audit_write('admin.role', 'Dodelio ulogu ' ||
      case p_role when 'owner' then 'Vlasnik' when 'support' then 'Podrška' else 'Čitalac' end ||
      ' · ' || public.admin_actor_name(p_user_id),
    p_reason, 'admin', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('from', v_old, 'to', p_role, 'revoked_invites', v_revoked), true);
end
$fn$;

create or replace function public.admin_remove(
  p_user_id uuid,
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
  v_name text := public.admin_actor_name(p_user_id);
  v_revoked integer := 0;
begin
  perform public.admin_require('owner', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_ROLE_CHANGE' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  delete from public.app_admins where user_id = p_user_id;
  if not found then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- L2: invites created by a removed admin die with their access.
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where invited_by = p_user_id and accepted_at is null and revoked_at is null;
  get diagnostics v_revoked = row_count;
  perform public.admin_audit_write('admin.remove', 'Uklonio pristup · ' || v_name, p_reason, 'admin',
    p_user_id::text, v_name, p_ip, p_user_agent, jsonb_build_object('revoked_invites', v_revoked), true);
end
$fn$;

-- ---------------------------------------------------------------------
-- Grants: callable RPCs to authenticated only; internals to nobody.
-- ---------------------------------------------------------------------
revoke all on function public.admin_account_venue_label(uuid) from public, anon, authenticated;
revoke all on function public.admin_active_venue_count(timestamptz) from public, anon, authenticated;
revoke all on function public.admin_account_status(uuid) from public, anon, authenticated;
do $grants$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_me()',
    'public.admin_overview()',
    'public.admin_paketi()',
    'public.admin_list_accounts(text, text, text, text, integer, integer)',
    'public.admin_account_detail(uuid)',
    'public.admin_list_audit(text, uuid, text, integer, integer, integer)',
    'public.admin_list_admins()',
    'public.admin_set_access(text, boolean, text, integer, text, text)',
    'public.admin_set_maintenance(boolean, text, text, text)',
    'public.admin_save_maintenance_message(text, text, timestamptz, timestamptz, text, text, text)',
    'public.admin_save_banner(uuid, text, text, timestamptz, timestamptz, text[], text, boolean, text, text, text)',
    'public.admin_end_banner(uuid, text, text, text)',
    'public.admin_list_banners()',
    'public.admin_add_note(uuid, text, text, text)',
    'public.admin_suspend_account(uuid, text, text, text)',
    'public.admin_lift_suspension(uuid, text, text, text)',
    'public.admin_grant_manual(uuid, text, timestamptz, text, text, text)',
    'public.admin_create_invite(text, text, text, text, text, text)',
    'public.admin_revoke_invite(uuid, text, text, text)',
    'public.admin_accept_invite(text)',
    'public.admin_set_role(uuid, text, text, text, text)',
    'public.admin_remove(uuid, text, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$grants$;

-- ---------------------------------------------------------------------
-- L4 (security review): Supabase default privileges give service_role
-- EXECUTE on every new function and ALL on every new table. The admin panel
-- never needs service_role for these (the app's service-role client only
-- calls the Auth admin API), so internals and admin RPCs are revoked from it
-- and direct writes incl. TRUNCATE (which bypasses row triggers) are revoked
-- on admin tables.
-- Kept: app_public_settings() (anon-safe flags) and billing_entitlement_row()
-- (billing paths). Hooks keep only supabase_auth_admin.
-- ---------------------------------------------------------------------
do $service_role_hygiene$
declare
  f regprocedure;
  t text;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (
        p.proname like 'admin\_%'
        or p.proname in (
          'app_admin_rank', 'app_admin_role', 'is_app_admin', 'is_app_admin_role',
          'app_admins_guard', 'app_settings_repair', 'app_request_gate',
          'is_user_suspended', 'dismiss_admin_banner',
          'active_manual_entitlement', 'manual_entitlements_no_overlap',
          'auth_hook_before_user_created', 'auth_hook_custom_access_token'
        )
      )
  loop
    execute format('revoke execute on function %s from service_role', f);
  end loop;
  foreach t in array array[
    'app_admins', 'admin_invites', 'admin_audit_log', 'app_settings', 'admin_notes',
    'account_suspensions', 'admin_banners', 'admin_banner_dismissals', 'manual_entitlements'
  ] loop
    -- Writes go only through the audited definer RPCs (or the SQL editor as postgres).
    execute format('revoke insert, update, delete, truncate, references, trigger on table public.%I from service_role', t);
  end loop;
  -- Only the definer audit writer uses this sequence.
  revoke all on sequence public.admin_audit_log_id_seq from public, anon, authenticated, service_role;
end
$service_role_hygiene$;

$migration_sql$;
end
$apply_migration$;
