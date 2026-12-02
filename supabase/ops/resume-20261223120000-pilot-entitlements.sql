-- Apply the missing pilot prerequisite and then the entitlement migration.
-- Run this entire file on the database where public.pilot_access is missing.
begin;

do $$
begin
  if to_regclass('public.manual_entitlements') is not null then
    raise exception 'Manual entitlements already exist. Review the current entitlement functions before running this repair.';
  end if;
end
$$;

-- 20261128_pilot_access.sql
-- Phase 3: Pilot program
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pilot_requested_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS public.pilot_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'pro',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NULL,
  note text NULL
);

ALTER TABLE public.pilot_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pilot_access_owner_read" ON public.pilot_access
  FOR SELECT USING (auth.uid() = user_id);

-- Only service_role can write (manual grants by Ivan)
-- No INSERT/UPDATE/DELETE policy for authenticated users

-- Effective plan logic note: paid subscription always wins over pilot.
-- Manual grant example:
-- INSERT INTO public.pilot_access (user_id, note) VALUES ('<uuid>', 'Pilot approved 2026-11-28');

-- 20261223120000_pilot_entitlements.sql
-- Phase 3: pilot request is not a grant. Paid access always beats a grant.
-- `?pilot=1` / signup metadata only stamps profiles.pilot_requested_at.
-- Ivan grants rows in public.pilot_access (service_role). Those map to Pro
-- when there is no paid subscription. manageSubscription stays false for
-- pure pilot so the Paddle portal is not offered.

create or replace function public.request_pilot_access()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.profiles
  set
    pilot_requested_at = coalesce(pilot_requested_at, now()),
    updated_at = now()
  where id = v_uid
  returning pilot_requested_at into v_at;

  return v_at;
end;
$$;

revoke all on function public.request_pilot_access() from public, anon;
grant execute on function public.request_pilot_access() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
  v_workspace_id uuid;
  v_pilot_requested boolean;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');
  v_pilot_requested := lower(coalesce(new.raw_user_meta_data ->> 'pilot_requested', ''))
    in ('true', '1', 'yes', 'on');

  insert into public.profiles (id, full_name, pilot_requested_at)
  values (
    new.id,
    coalesce(v_full_name, ''),
    case when v_pilot_requested then now() else null end
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        pilot_requested_at = coalesce(public.profiles.pilot_requested_at, excluded.pilot_requested_at),
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name
       or (public.profiles.pilot_requested_at is null and excluded.pilot_requested_at is not null);

  select wm.workspace_id into v_workspace_id
  from public.workspace_members wm
  where wm.user_id = new.id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name, created_by)
    values ('Moja kuhinja', new.id)
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner')
    on conflict do nothing;
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  select new.id, coalesce(v_venue_name, 'Moj lokal'), v_workspace_id
  where not exists (
    select 1 from public.venues v where v.owner_id = new.id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql
stable
set search_path = public
as $$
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
  grant_row as (
    select case
      when pa.plan = 'advanced' then 'business'
      when pa.plan in ('starter', 'pro', 'team', 'business') then pa.plan
      else 'pro'
    end as plan
    from public.pilot_access pa
    where pa.user_id = p_user_id
      and pa.starts_at <= now()
      and (pa.ends_at is null or pa.ends_at > now())
    limit 1
  )
  select q.plan, q.subscription, q.grace
  from (
    select 1 as pref, p.plan, p.subscription, p.grace
    from paid p
    where p.plan is not null and p.plan <> 'free'
    union all
    select 2, g.plan, null::public.subscriptions, false
    from grant_row g
    where not exists (
      select 1 from paid p where p.plan is not null and p.plan <> 'free'
    )
    union all
    select 3, 'free'::text, p.subscription, false
    from paid p
    where p.plan = 'free'
      and not exists (select 1 from grant_row)
  ) q
  order by q.pref
  limit 1
$$;

revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

create or replace function public.get_entitlements(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  entitlement record;
  effective text;
  pro_plus boolean;
  starter_plus boolean;
  member_limit integer;
  has_paddle boolean;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'team', 'business');
  member_limit := public.plan_member_limit(effective);
  has_paddle := (entitlement.subscription).paddle_subscription_id is not null;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', (entitlement.subscription).paddle_customer_id,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free' and has_paddle,
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', starter_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

create or replace function tenant_private.workspace_has_feature(
  p_workspace_id uuid,
  p_feature text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_plan text;
  v_paddle_id text;
  v_pro_plus boolean;
  v_starter_plus boolean;
begin
  if p_workspace_id is null or p_feature is null or length(trim(p_feature)) = 0 then
    return false;
  end if;

  select wm.user_id into v_owner
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.role = 'owner'
  order by wm.created_at asc, wm.user_id
  limit 1;

  if v_owner is null then
    return false;
  end if;

  select ent.plan, (ent.subscription).paddle_subscription_id
  into v_plan, v_paddle_id
  from public.billing_entitlement_row(v_owner) ent;
  v_plan := coalesce(v_plan, 'free');
  v_pro_plus := v_plan in ('pro', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'team', 'business');

  return case p_feature
    when 'allergens' then v_starter_plus
    when 'pos_import' then v_pro_plus
    when 'accounting_norms' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free' and v_paddle_id is not null
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_pro_plus
    when 'foodCostVariance' then v_pro_plus
    when 'foodCostAlarm' then v_starter_plus
    when 'food_cost_alarm' then v_starter_plus
    when 'stockAlerts' then v_starter_plus
    when 'stock_alerts' then v_starter_plus
    when 'purchaseOrders' then v_pro_plus
    when 'purchase_orders' then v_pro_plus
    when 'basicReports' then v_pro_plus
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_pro_plus
    when 'teamMembers' then v_plan <> 'free'
    when 'waste_log' then v_starter_plus
    when 'wasteLog' then v_starter_plus
    when 'waste_export_csv' then v_starter_plus
    when 'wasteExportCsv' then v_starter_plus
    when 'waste_export_pdf_xlsx' then v_pro_plus
    when 'wasteExportPdfXlsx' then v_pro_plus
    else false
  end;
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;

commit;
