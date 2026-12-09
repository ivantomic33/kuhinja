-- Update 2.1, group 4 (S15, S16): plan limits per workspace, one plan normalization.
--
-- (a) Free caps were counted per venue and venues were unlimited (REST insert),
--     so a Free user could multiply the caps. Now: caps count per workspace and
--     Free/Pro get 1 venue per workspace (Business unlimited); clients can no longer
--     insert venues directly (ensure_default_venue creates the first one).
-- (b) Limits and the stock_moves billing policy used the caller's own plan, so a
--     manager in a Pro workspace got the Free caps. Now they use the workspace plan.
-- (c) starter/team/advanced are normalized in one place: tenant_private.normalize_plan.
-- public.effective_owner_plan is unchanged (it must not become a plan oracle).
--
-- Numbers (needs confirmation): 25 ingredients, 10 recipes, 1 checklist template,
-- 15 stock items per Free workspace; 1 venue per Free/Pro workspace; 3 owned workspaces per user.

-- ---------------------------------------------------------------------------
-- 4e. One plan normalization
-- ---------------------------------------------------------------------------
create or replace function tenant_private.normalize_plan(p_plan text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case coalesce(p_plan, 'free')
    when 'starter' then 'pro'
    when 'team' then 'business'
    when 'advanced' then 'business'
    else coalesce(p_plan, 'free')
  end;
$$;

revoke all on function tenant_private.normalize_plan(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4a. Workspace plan (internal; same owner selection as workspace_has_feature)
-- ---------------------------------------------------------------------------
create or replace function tenant_private.workspace_effective_plan(p_workspace_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select wm.user_id into v_owner
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.role = 'owner'
  order by wm.created_at asc, wm.user_id
  limit 1;

  if v_owner is null then
    return 'free';
  end if;
  return tenant_private.normalize_plan((select ent.plan from public.billing_entitlement_row(v_owner) ent));
end;
$$;

revoke all on function tenant_private.workspace_effective_plan(uuid) from public, anon, authenticated;

-- Members read the label through the existing RPC; it now shares the internal function.
create or replace function public.workspace_plan(p_workspace_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if current_setting('role') <> 'service_role'
     and not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return tenant_private.workspace_effective_plan(p_workspace_id);
end;
$$;

revoke all on function public.workspace_plan(uuid) from public, anon, authenticated;
grant execute on function public.workspace_plan(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4b. Free caps per workspace
-- ---------------------------------------------------------------------------
create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_count integer;
begin
  -- *_enforce_free_limit sorts before *_set_workspace, so workspace_id may still be null.
  v_workspace := coalesce(new.workspace_id, (select v.workspace_id from public.venues v where v.id = new.venue_id));
  if v_workspace is null then
    raise exception 'Venue not found';
  end if;

  if tenant_private.workspace_effective_plan(v_workspace) <> 'free' then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer into v_count from public.ingredients i where i.workspace_id = v_workspace;
    if v_count >= 25 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_INGREDIENTS: maximum 25 ingredients per workspace';
    end if;

  elsif tg_table_name = 'recipes' then
    select count(*)::integer into v_count from public.recipes r where r.workspace_id = v_workspace;
    if v_count >= 10 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_RECIPES: maximum 10 recipes per workspace';
    end if;

  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer into v_count from public.checklist_templates t where t.workspace_id = v_workspace;
    if v_count >= 1 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_TEMPLATES: maximum 1 checklist templates per workspace';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_stock_item_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_count integer;
begin
  v_workspace := coalesce(new.workspace_id, (select v.workspace_id from public.venues v where v.id = new.venue_id));
  if v_workspace is null then
    raise exception 'Venue not found';
  end if;

  if tenant_private.workspace_effective_plan(v_workspace) <> 'free' then
    return new;
  end if;

  select count(*)::integer into v_count from public.stock_levels s where s.workspace_id = v_workspace;
  if v_count >= 15 then
    raise exception 'LIMIT_REACHED:FREE_LIMIT_STOCK_ITEMS: maximum 15 stock items per workspace';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_free_limit(), public.enforce_stock_item_limit()
  from public, anon, authenticated;

create index if not exists checklist_templates_workspace_id_idx on public.checklist_templates (workspace_id);

-- ---------------------------------------------------------------------------
-- 4c. Venues: 1 per Free/Pro workspace, no direct client INSERT
-- ---------------------------------------------------------------------------
create or replace function public.enforce_venue_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workspace_id is null
     or tenant_private.workspace_effective_plan(new.workspace_id) = 'business' then
    return new;
  end if;
  if exists (select 1 from public.venues v where v.workspace_id = new.workspace_id) then
    raise exception 'LIMIT_REACHED:VENUE_LIMIT: maximum 1 venue per workspace' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_venue_limit() from public, anon, authenticated;

-- Name sorts after venues_set_workspace, so workspace_id is already filled.
drop trigger if exists venues_venue_limit on public.venues;
create trigger venues_venue_limit
  before insert on public.venues
  for each row execute function public.enforce_venue_limit();

revoke insert on public.venues from public, anon, authenticated;
drop policy if exists "Owners can insert own venues" on public.venues;
drop policy if exists venues_insert_manager on public.venues;

-- First venue after sign-up (auth callback). handle_new_user normally creates it;
-- this is the fallback. Returns the caller's oldest venue when one exists.
create or replace function public.ensure_default_venue(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_venue uuid;
  v_workspace uuid;
begin
  if v_user is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ensure_default_venue:' || v_user::text, 0));

  select v.id into v_venue from public.venues v
  where v.owner_id = v_user
  order by v.created_at asc
  limit 1;
  if v_venue is not null then
    return v_venue;
  end if;

  -- Creating needs aal2 for factor users, like every other write.
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;

  select wm.workspace_id into v_workspace from public.workspace_members wm
  where wm.user_id = v_user and wm.role = 'owner'
  order by wm.created_at asc
  limit 1;
  if v_workspace is null then
    raise exception 'Workspace owner not found' using errcode = '42501';
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  values (v_user, coalesce(nullif(left(trim(coalesce(p_name, '')), 120), ''), 'Moj lokal'), v_workspace)
  returning id into v_venue;
  return v_venue;
end;
$$;

revoke all on function public.ensure_default_venue(text) from public, anon;
grant execute on function public.ensure_default_venue(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4d. create_workspace: at most 3 owned workspaces per user (needs confirmation)
-- ---------------------------------------------------------------------------
create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_user_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('create_workspace:' || v_user_id::text, 0));
  if (
    select count(*) from public.workspace_members wm
    where wm.user_id = v_user_id and wm.role = 'owner'
  ) >= 3 then
    raise exception 'WORKSPACE_LIMIT' using errcode = 'P0001';
  end if;

  insert into public.workspaces (name, created_by)
  values (trim(p_name), v_user_id)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

revoke all on function public.create_workspace(text) from public, anon, authenticated;
grant execute on function public.create_workspace(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4e. Feature map on the normalized plan (starter = pro, team/advanced = business)
-- ---------------------------------------------------------------------------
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
  v_pro_plus boolean;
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
  v_pro_plus := v_plan in ('pro', 'business');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'pos_import' then v_pro_plus
    when 'accounting_norms' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free' and v_paddle_id is not null
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_pro_plus
    when 'foodCostVariance' then v_pro_plus
    when 'foodCostAlarm' then v_pro_plus
    when 'food_cost_alarm' then v_pro_plus
    when 'stockAlerts' then v_pro_plus
    when 'stock_alerts' then v_pro_plus
    when 'purchaseOrders' then v_pro_plus
    when 'purchase_orders' then v_pro_plus
    when 'basicReports' then v_pro_plus
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_pro_plus
    when 'teamMembers' then v_plan <> 'free'
    when 'waste_log' then v_pro_plus
    when 'wasteLog' then v_pro_plus
    when 'waste_export_csv' then v_pro_plus
    when 'wasteExportCsv' then v_pro_plus
    when 'waste_export_pdf_xlsx' then v_pro_plus
    when 'wasteExportPdfXlsx' then v_pro_plus
    when 'reviewAlerts' then v_pro_plus
    when 'review_alerts' then v_pro_plus
    when 'tableReservations' then v_pro_plus
    else false
  end;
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
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free' and has_paddle,
      'schedule', pro_plus,
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', pro_plus,
      'stockAlerts', pro_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', pro_plus,
      'stockWriteOff', pro_plus,
      'stockRestock', pro_plus,
      'stockInventory', pro_plus,
      'teamMembers', pro_plus,
      'allergens', pro_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', pro_plus,
      'waste_log', pro_plus,
      'wasteExportCsv', pro_plus,
      'waste_export_csv', pro_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus,
      'reviewAlerts', pro_plus,
      'review_alerts', pro_plus,
      'tableReservations', pro_plus
    ),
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

-- Ranks: 4 = business, 2 = pro, 0 = free (legacy team now ranks as business, starter as pro).
create or replace function public.schedule_rank(p_owner uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case tenant_private.normalize_plan((select ent.plan from public.billing_entitlement_row(p_owner) ent))
    when 'business' then 4 when 'pro' then 2 else 0 end;
$$;

revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;

-- Direct stock writes check the workspace plan (not the writer's own), normalized.
drop policy if exists stock_moves_check_billing on public.stock_moves;
create policy stock_moves_check_billing on public.stock_moves as restrictive
  for insert to authenticated with check (
    (type <> 'otpis' or public.workspace_plan(workspace_id) <> 'free')
    and (type <> 'korekcija' or public.workspace_plan(workspace_id) in ('pro', 'business'))
    and (type <> 'dopuna' or unit_cost is null or public.workspace_plan(workspace_id) <> 'free')
  );
