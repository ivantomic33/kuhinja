-- manual_entitlements + entitlement merge (manual plan wins over Paddle; binding, round 2).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- manual_entitlements: admin-granted plans, separate from Paddle data.
-- Binding (Ivan, round 2): an ACTIVE manual grant sets the effective plan,
-- even over an active Paddle subscription. Paddle rows are never touched.
-- When the grant expires or is revoked, the Paddle/grace logic applies, else Free.
-- =====================================================================

create table if not exists public.manual_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('starter', 'pro', 'team', 'business')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  reason text not null check (char_length(btrim(reason)) > 0),
  granted_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text,
  source text not null default 'admin' check (source in ('admin', 'pilot_access')),
  constraint manual_entitlements_window check (ends_at is null or ends_at > starts_at)
);
create index if not exists manual_entitlements_user_idx
  on public.manual_entitlements (user_id, starts_at desc) where revoked_at is null;
create index if not exists manual_entitlements_ends_at_idx
  on public.manual_entitlements (ends_at) where revoked_at is null;
-- Idempotency marker for the pilot_access copy.
create unique index if not exists manual_entitlements_pilot_source_key
  on public.manual_entitlements (user_id, plan, starts_at, coalesce(ends_at, 'infinity'::timestamptz))
  where source = 'pilot_access';

-- At most one non-revoked grant per user may overlap in time (covers "one active").
create or replace function public.manual_entitlements_no_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.revoked_at is not null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('manual_entitlements:' || new.user_id::text));
  if exists (
    select 1 from public.manual_entitlements m
    where m.user_id = new.user_id
      and m.id <> new.id
      and m.revoked_at is null
      and tstzrange(m.starts_at, coalesce(m.ends_at, 'infinity'::timestamptz))
          && tstzrange(new.starts_at, coalesce(new.ends_at, 'infinity'::timestamptz))
  ) then
    raise exception 'MANUAL_GRANT_OVERLAP' using errcode = '23P01';
  end if;
  return new;
end
$fn$;

drop trigger if exists manual_entitlements_no_overlap on public.manual_entitlements;
create trigger manual_entitlements_no_overlap
  before insert or update of starts_at, ends_at, revoked_at, user_id on public.manual_entitlements
  for each row execute function public.manual_entitlements_no_overlap();

alter table public.manual_entitlements enable row level security;
alter table public.manual_entitlements force row level security;
revoke all on table public.manual_entitlements from public, anon, authenticated, service_role;
grant select on table public.manual_entitlements to authenticated;
drop policy if exists manual_entitlements_select_support on public.manual_entitlements;
create policy manual_entitlements_select_support on public.manual_entitlements
  for select to authenticated
  using (public.admin_has('support'));
revoke all on function public.manual_entitlements_no_overlap() from public, anon, authenticated;

-- Currently active manual grant (or none).
create or replace function public.active_manual_entitlement(p_user_id uuid)
returns public.manual_entitlements
language sql
stable
security definer
set search_path = ''
as $fn$
  select m.*
  from public.manual_entitlements m
  where m.user_id = p_user_id
    and m.revoked_at is null
    and m.starts_at <= now()
    and (m.ends_at is null or m.ends_at > now())
  order by m.starts_at desc, m.created_at desc
  limit 1
$fn$;
revoke all on function public.active_manual_entitlement(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Entitlement merge. Same signature and Paddle logic as
-- 20261223120000_pilot_entitlements.sql; pilot_access is no longer read.
-- ---------------------------------------------------------------------
create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql
stable
set search_path = public
as $fn$
  with paid as (
    select
      case effective.plan when 'advanced' then 'business' else effective.plan end as plan,
      s as subscription,
      timing.in_grace and effective.plan <> 'free' as grace
    from public.subscriptions s
    cross join lateral (
      select coalesce(s.status = 'past_due' and now() < s.current_period_end + interval '72 hours', false) as in_grace,
             coalesce(s.status = 'canceled' and now() < s.current_period_end, false) as paid_canceled
    ) timing
    cross join lateral (
      select case
        when s.status in ('active', 'trialing') and s.paid_access_until > now()
          then coalesce(s.paid_access_plan, s.plan_key)
        when s.status in ('active', 'trialing') or timing.in_grace or timing.paid_canceled then s.plan_key
        else 'free'
      end as plan
    ) effective
    where s.user_id = p_user_id
    order by case effective.plan
        when 'business' then 4 when 'advanced' then 4 when 'team' then 3
        when 'pro' then 2 when 'starter' then 1 else 0 end desc,
      (s.status in ('active', 'trialing')) desc,
      s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
    limit 1
  ),
  manual as (
    select m.plan
    from public.manual_entitlements m
    where m.user_id = p_user_id
      and m.revoked_at is null
      and m.starts_at <= now()
      and (m.ends_at is null or m.ends_at > now())
    order by m.starts_at desc, m.created_at desc
    limit 1
  )
  select q.plan, q.subscription, q.grace
  from (
    -- 1. Active manual grant wins; keep the Paddle row so manageSubscription
    --    stays true while Paddle keeps billing.
    select 1 as pref, m.plan, (select p.subscription from paid p) as subscription, false as grace
    from manual m
    union all
    select 2, p.plan, p.subscription, p.grace
    from paid p
    where p.plan is not null and p.plan <> 'free'
      and not exists (select 1 from manual)
    union all
    select 3, 'free'::text, p.subscription, false
    from paid p
    where p.plan = 'free'
      and not exists (select 1 from manual)
  ) q
  order by q.pref
  limit 1
$fn$;
revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

$migration_sql$;
end
$apply_migration$;
