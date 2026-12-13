-- Update 2.1 group 14c (O8): one feature -> plan map.
--
-- tenant_private.feature_plans replaces the copied `case p_feature when ...`
-- lists. tenant_private.workspace_has_feature and public.get_entitlements read
-- it; public.workspace_has_feature (membership wrapper) delegates and is
-- unchanged. Both functions are copied from 20270129120600_haccp_feature_gate.sql;
-- only the feature lookup changes.
--
-- Seeded with exactly the behaviour of 20270129120600: every feature is Pro+.
-- The old `v_plan <> 'free'` branches (schedule, prepListPdf, stockWriteOff,
-- stockRestock, teamMembers) equal Pro+ for every normalized plan
-- (free/pro/business); a plan value outside those three now gets false instead
-- of true there (fail closed). manageSubscription (plan not free and a Paddle
-- subscription) stays in code. in_entitlements = false marks the three aliases
-- get_entitlements never returned, so its output is unchanged.
-- O5 (plan cache table): not built, see Update 2.1 Q16.

create table if not exists tenant_private.feature_plans (
  feature text primary key,
  min_plan text not null check (min_plan in ('free', 'pro', 'business')),
  in_entitlements boolean not null default true
);
alter table tenant_private.feature_plans enable row level security;
revoke all on tenant_private.feature_plans from public, anon, authenticated;

insert into tenant_private.feature_plans (feature, min_plan, in_entitlements) values
  ('allergens', 'pro', true),
  ('pos_import', 'pro', true),
  ('accounting_norms', 'pro', true),
  ('schedule', 'pro', true),
  ('priceHistory', 'pro', true),
  ('foodCostVariance', 'pro', true),
  ('foodCostAlarm', 'pro', true),
  ('food_cost_alarm', 'pro', false),
  ('stockAlerts', 'pro', true),
  ('stock_alerts', 'pro', false),
  ('purchaseOrders', 'pro', true),
  ('purchase_orders', 'pro', false),
  ('basicReports', 'pro', true),
  ('prepListPdf', 'pro', true),
  ('stockWriteOff', 'pro', true),
  ('stockRestock', 'pro', true),
  ('stockInventory', 'pro', true),
  ('teamMembers', 'pro', true),
  ('waste_log', 'pro', true),
  ('wasteLog', 'pro', true),
  ('waste_export_csv', 'pro', true),
  ('wasteExportCsv', 'pro', true),
  ('waste_export_pdf_xlsx', 'pro', true),
  ('wasteExportPdfXlsx', 'pro', true),
  ('reviewAlerts', 'pro', true),
  ('review_alerts', 'pro', true),
  ('tableReservations', 'pro', true),
  ('haccp', 'pro', true)
on conflict (feature) do update
  set min_plan = excluded.min_plan, in_entitlements = excluded.in_entitlements;

create or replace function tenant_private.workspace_has_feature(
  p_workspace_id uuid,
  p_feature text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_plan text;
  v_paddle_id text;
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
  v_plan := tenant_private.normalize_plan(v_plan);

  if p_feature = 'manageSubscription' then
    return v_plan <> 'free' and v_paddle_id is not null;
  end if;

  -- Unknown plan or feature: array_position/no row gives false.
  return coalesce((
    select array_position(array['free', 'pro', 'business'], v_plan)
             >= array_position(array['free', 'pro', 'business'], f.min_plan)
    from tenant_private.feature_plans f
    where f.feature = p_feature
  ), false);
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;

create or replace function public.get_entitlements(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  entitlement record;
  effective text;
  pro_plus boolean;
  member_limit integer;
  has_paddle boolean;
  profile_customer text;
  plan_features jsonb;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := tenant_private.normalize_plan(entitlement.plan);
  pro_plus := effective in ('pro', 'business');
  member_limit := public.plan_member_limit(effective);
  has_paddle := (entitlement.subscription).paddle_subscription_id is not null;
  select p.paddle_customer_id into profile_customer from public.profiles p where p.id = p_user_id;

  select coalesce(jsonb_object_agg(
    f.feature,
    coalesce(array_position(array['free', 'pro', 'business'], effective)
               >= array_position(array['free', 'pro', 'business'], f.min_plan), false)
  ), '{}'::jsonb)
  into plan_features
  from tenant_private.feature_plans f
  where f.in_entitlements;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', coalesce(
      (entitlement.subscription).paddle_customer_id,
      profile_customer
    ),
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object('manageSubscription', effective <> 'free' and has_paddle) || plan_features,
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 10 end,
      'ingredients', case when effective = 'free' then 25 end,
      'templates', case when effective = 'free' then 1 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case when effective = 'free' then 15 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
