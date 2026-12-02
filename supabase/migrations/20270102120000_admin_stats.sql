-- Admin panel: Statistika page loader + audited CSV export of accounts.
--
-- admin_stats(p_days): aggregates for every admin role (reader gets numbers
-- only); names / venue lists only for support+, per-admin activity only for
-- the owner. admin_log_export(): audit row for the accounts CSV download.
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

create index if not exists subscriptions_created_at_idx on public.subscriptions (created_at);
create index if not exists subscriptions_canceled_at_idx on public.subscriptions (canceled_at) where canceled_at is not null;
create index if not exists admin_audit_log_occurred_actor_idx on public.admin_audit_log (occurred_at desc, actor_id);

create or replace function public.admin_stats(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('reader');
  v_support boolean := public.app_admin_rank(v_role) >= 2;
  v_owner boolean := public.app_admin_rank(v_role) >= 3;
  v_days integer := case when p_days in (7, 30, 90, 365) then p_days else 30 end;
  v_since timestamptz := now() - make_interval(days => v_days);
  v_month0 timestamp := date_trunc('month', now() at time zone 'Europe/Belgrade');
  v_result jsonb;
begin
  with
  -- Paying now: Paddle active/trialing or an active manual grant.
  paying as (
    select s.user_id from public.subscriptions s
    where s.status in ('active', 'trialing') and s.plan_key <> 'free'
    union
    select m.user_id from public.manual_entitlements m
    where m.revoked_at is null and m.starts_at <= now() and (m.ends_at is null or m.ends_at > now())
  ),
  cohort as (
    select p.id,
      u.email_confirmed_at,
      u.last_sign_in_at,
      exists (
        select 1 from public.venues v
        where v.owner_id = p.id
          or exists (select 1 from public.workspace_members wm
                     where wm.workspace_id = v.workspace_id and wm.user_id = p.id)
      ) as has_venue,
      exists (
        select 1 from public.recipes r
        join public.venues v on v.id = r.venue_id
        where v.owner_id = p.id
          or exists (select 1 from public.workspace_members wm
                     where wm.workspace_id = v.workspace_id and wm.user_id = p.id)
      ) as has_recipe,
      exists (select 1 from paying x where x.user_id = p.id) as is_paying
    from public.profiles p
    left join auth.users u on u.id = p.id
    where p.created_at >= v_since
  ),
  venue_usage as (
    select v.id, v.name, v.owner_id, v.created_at,
      (select count(*) from public.recipes r where r.venue_id = v.id) as recipes,
      (select count(*) from public.ingredients i where i.venue_id = v.id) as ingredients,
      (select count(*) from public.workspace_members wm where wm.workspace_id = v.workspace_id) as members
    from public.venues v
  ),
  dormant as (
    select u.id as user_id, u.last_sign_in_at
    from auth.users u
    where u.id in (select user_id from paying)
      and (u.last_sign_in_at is null or u.last_sign_in_at < now() - interval '14 days')
  )
  select jsonb_build_object(
    'role', v_role,
    'now', now(),
    'days', v_days,
    'active_users', (
      select jsonb_build_object(
        'd1', count(*) filter (where u.last_sign_in_at >= now() - interval '1 day'),
        'd7', count(*) filter (where u.last_sign_in_at >= now() - interval '7 days'),
        'd30', count(*) filter (where u.last_sign_in_at >= now() - interval '30 days'),
        'never', count(*) filter (where u.last_sign_in_at is null),
        'total', count(*))
      from auth.users u
      where coalesce(u.is_anonymous, false) = false),
    'active_venues', jsonb_build_object(
      'd7', public.admin_active_venue_count(now() - interval '7 days'),
      'd30', public.admin_active_venue_count(now() - interval '30 days'),
      'total', (select count(*) from public.venues)),
    'funnel', (
      select jsonb_build_object(
        'registered', count(*),
        'confirmed', count(*) filter (where c.email_confirmed_at is not null),
        'with_venue', count(*) filter (where c.has_venue),
        'with_recipe', count(*) filter (where c.has_recipe),
        'paying', count(*) filter (where c.is_paying),
        'active_7d', count(*) filter (where c.last_sign_in_at >= now() - interval '7 days'))
      from cohort c),
    'monthly', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(m.m, 'YYYY-MM'),
        'registrations', (select count(*) from public.profiles p
          where p.created_at >= (m.m at time zone 'Europe/Belgrade')
            and p.created_at < ((m.m + interval '1 month') at time zone 'Europe/Belgrade')),
        'new_paid', (select count(*) from public.subscriptions s
          where s.plan_key <> 'free'
            and s.created_at >= (m.m at time zone 'Europe/Belgrade')
            and s.created_at < ((m.m + interval '1 month') at time zone 'Europe/Belgrade')),
        'canceled', (select count(*) from public.subscriptions s
          where s.plan_key <> 'free'
            and s.canceled_at >= (m.m at time zone 'Europe/Belgrade')
            and s.canceled_at < ((m.m + interval '1 month') at time zone 'Europe/Belgrade'))
      ) order by m.m), '[]'::jsonb)
      from generate_series(v_month0 - interval '11 months', v_month0, interval '1 month') as m(m)),
    'billing', jsonb_build_object(
      'new_paid', (select count(*) from public.subscriptions s
        where s.plan_key <> 'free' and s.created_at >= v_since),
      'canceled', (select count(*) from public.subscriptions s
        where s.plan_key <> 'free' and s.canceled_at >= v_since),
      'active_at_start', (select count(*) from public.subscriptions s
        where s.plan_key <> 'free' and s.created_at < v_since
          and s.status not in ('incomplete', 'incomplete_expired')
          and (s.canceled_at is null or s.canceled_at >= v_since)),
      'trialing', (select count(*) from public.subscriptions s
        where s.status = 'trialing' and s.plan_key <> 'free'),
      'cancel_scheduled', (select count(*) from public.subscriptions s
        where s.status in ('active', 'trialing') and s.plan_key <> 'free' and s.cancel_at_period_end),
      'past_due', (select count(*) from public.subscriptions s where s.status = 'past_due'),
      'manual_granted', (select count(*) from public.manual_entitlements m
        where m.created_at >= v_since and m.source = 'admin'),
      'paying', (select count(*) from paying)),
    'dormant_paying', jsonb_build_object(
      'count', (select count(*) from dormant),
      'rows', case when v_support then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'user_id', d.user_id,
          'label', coalesce(public.admin_account_venue_label(d.user_id), public.admin_actor_name(d.user_id)),
          'last_sign_in_at', d.last_sign_in_at) order by d.last_sign_in_at nulls first), '[]'::jsonb)
        from (select * from dormant order by last_sign_in_at nulls first limit 10) d)
      else null end),
    'usage', jsonb_build_object(
      'venues', jsonb_build_object('total', (select count(*) from public.venues),
        'new', (select count(*) from public.venues v where v.created_at >= v_since)),
      'recipes', jsonb_build_object('total', (select count(*) from public.recipes),
        'new', (select count(*) from public.recipes r where r.created_at >= v_since)),
      'ingredients', jsonb_build_object('total', (select count(*) from public.ingredients),
        'new', (select count(*) from public.ingredients i where i.created_at >= v_since)),
      'purchase_orders', jsonb_build_object('total', (select count(*) from public.purchase_orders),
        'new', (select count(*) from public.purchase_orders o where o.created_at >= v_since)),
      'waste_entries', jsonb_build_object('total', (select count(*) from public.waste_entries),
        'new', (select count(*) from public.waste_entries w where w.created_at >= v_since)),
      'pos_imports', jsonb_build_object('total', (select count(*) from public.pos_imports),
        'new', (select count(*) from public.pos_imports pi where pi.created_at >= v_since)),
      'members', jsonb_build_object('total', (select count(*) from public.workspace_members),
        'new', (select count(*) from public.workspace_members wm where wm.created_at >= v_since)),
      'avg_team', (select round(avg(x.n), 1) from (
        select count(*) as n from public.workspace_members wm group by wm.workspace_id) x),
      'venues_without_recipes', (select count(*) from venue_usage vu where vu.recipes = 0)),
    'top_venues', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'owner_id', t.owner_id, 'name', t.name, 'recipes', t.recipes,
        'ingredients', t.ingredients, 'members', t.members, 'created_at', t.created_at)
        order by t.recipes desc, t.ingredients desc), '[]'::jsonb)
      from (select * from venue_usage order by recipes desc, ingredients desc limit 10) t)
    else null end,
    'support', jsonb_build_object(
      'waiting_support', (select count(*) from public.support_tickets t where t.status = 'waiting_support'),
      'waiting_user', (select count(*) from public.support_tickets t where t.status = 'waiting_user'),
      'resolved', (select count(*) from public.support_tickets t where t.status = 'resolved'),
      'created', (select count(*) from public.support_tickets t where t.created_at >= v_since),
      'stale_24h', (select count(*) from public.support_tickets t
        where t.status = 'waiting_support' and t.updated_at < now() - interval '24 hours'),
      'median_first_reply_h', (
        select round((percentile_cont(0.5) within group (
          order by extract(epoch from (f.first_reply - t.created_at)) / 3600))::numeric, 1)
        from public.support_tickets t
        cross join lateral (
          select min(m.created_at) as first_reply from public.support_ticket_messages m
          where m.ticket_id = t.id and m.sender = 'support') f
        where t.created_at >= v_since and f.first_reply is not null)),
    'audit_groups', case when v_support then (
      select coalesce(jsonb_object_agg(x.grp, x.n), '{}'::jsonb) from (
        select split_part(l.action, '.', 1) as grp, count(*) as n
        from public.admin_audit_log l where l.occurred_at >= v_since group by 1) x)
    else null end,
    'admin_activity', case when v_owner then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'actor_id', x.actor_id, 'actor', x.actor_name, 'role', x.actor_role,
        'actions', x.n, 'dangerous', x.d, 'last_at', x.last_at) order by x.n desc), '[]'::jsonb)
      from (
        select l.actor_id,
          (array_agg(l.actor_name order by l.occurred_at desc))[1] as actor_name,
          (array_agg(l.actor_role order by l.occurred_at desc))[1] as actor_role,
          count(*) as n,
          count(*) filter (where l.dangerous) as d,
          max(l.occurred_at) as last_at
        from public.admin_audit_log l
        where l.actor_id is not null and l.occurred_at >= v_since
        group by l.actor_id) x)
    else null end
  ) into v_result;
  return v_result;
end
$fn$;

-- Audit row for a CSV export of account data (names + emails leave the panel).
create or replace function public.admin_log_export(
  p_kind text,
  p_rows integer,
  p_filters text,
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
  if p_kind is distinct from 'accounts' then
    raise exception 'ADMIN_UNKNOWN_ACTION' using errcode = '22023';
  end if;
  return public.admin_audit_write(
    'user.export',
    'Izvezao CSV korisnika · ' || greatest(coalesce(p_rows, 0), 0) || ' redova',
    coalesce(nullif(left(btrim(coalesce(p_filters, '')), 300), ''), 'Bez filtera'),
    'export', null, null, p_ip, p_user_agent,
    jsonb_build_object('rows', greatest(coalesce(p_rows, 0), 0)), true);
end
$fn$;

revoke all on function public.admin_stats(integer) from public, anon, service_role;
grant execute on function public.admin_stats(integer) to authenticated;
revoke all on function public.admin_log_export(text, integer, text, text, text) from public, anon, service_role;
grant execute on function public.admin_log_export(text, integer, text, text, text) to authenticated;

$migration_sql$;
end
$apply_migration$;
