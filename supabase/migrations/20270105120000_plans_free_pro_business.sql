-- Plans: only Free, Pro and Business remain. Starter → Pro, Team → Business.
-- Free limits raised: 10 recipes, 25 ingredients, 15 stock items (trebovanje).
-- Keep in sync with lib/plan/entitlements.ts.

-- ---------------------------------------------------------------------------
-- Existing rows: move removed plans onto the next remaining plan.
-- ---------------------------------------------------------------------------

update public.subscriptions set plan_key = 'pro' where plan_key = 'starter';
update public.subscriptions set plan_key = 'business' where plan_key = 'team';
update public.subscriptions set paid_access_plan = 'pro' where paid_access_plan = 'starter';
update public.subscriptions set paid_access_plan = 'business' where paid_access_plan = 'team';
update public.profiles set plan = 'pro' where plan = 'starter';
update public.profiles set plan = 'business' where plan = 'team';
update public.manual_entitlements set plan = 'pro' where plan = 'starter';
update public.manual_entitlements set plan = 'business' where plan = 'team';
update public.admin_banners
set target_plans = (
  select coalesce(array_agg(distinct mapped), array['free','pro','business'])
  from (
    select case p when 'starter' then 'pro' when 'team' then 'business' else p end as mapped
    from unnest(target_plans) as p
  ) m
)
where target_plans && array['starter', 'team'];

-- ---------------------------------------------------------------------------
-- Legacy input (old Paddle webhooks, old clients) is normalized on write.
-- ---------------------------------------------------------------------------

create or replace function public.normalize_subscription_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan_key in ('advanced', 'team') then new.plan_key := 'business'; end if;
  if new.plan_key = 'starter' then new.plan_key := 'pro'; end if;
  if new.paid_access_plan in ('advanced', 'team') then new.paid_access_plan := 'business'; end if;
  if new.paid_access_plan = 'starter' then new.paid_access_plan := 'pro'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_subscription_plan_input() from public, anon, authenticated;

create or replace function public.normalize_profile_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan in ('advanced', 'team') then new.plan := 'business'; end if;
  if new.plan = 'starter' then new.plan := 'pro'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_profile_plan_input() from public, anon, authenticated;

create or replace function public.normalize_manual_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan = 'team' then new.plan := 'business'; end if;
  if new.plan = 'starter' then new.plan := 'pro'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_manual_plan_input() from public, anon, authenticated;
drop trigger if exists normalize_manual_plan_input on public.manual_entitlements;
create trigger normalize_manual_plan_input
  before insert or update of plan on public.manual_entitlements
  for each row execute function public.normalize_manual_plan_input();

-- ---------------------------------------------------------------------------
-- Free hard caps: recipes 10, ingredients 25, templates 1. Pro+ unlimited.
-- ---------------------------------------------------------------------------

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');
  if v_plan <> 'free' then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 25 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_INGREDIENTS: maximum 25 ingredients per venue';
    end if;

  elsif tg_table_name = 'recipes' then
    select count(*)::integer into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 10 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_RECIPES: maximum 10 recipes per venue';
    end if;

  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_TEMPLATES: maximum 1 checklist templates per venue';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- stock_levels (trebovanje): Free 15, Pro+ unlimited.
-- ---------------------------------------------------------------------------

create or replace function public.enforce_stock_item_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');
  if v_plan <> 'free' then
    return new;
  end if;

  select count(*)::integer into v_count
  from public.stock_levels s
  where s.venue_id = new.venue_id;

  if v_count >= 15 then
    raise exception 'LIMIT_REACHED:FREE_LIMIT_STOCK_ITEMS: maximum 15 stock items per venue';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_free_limit(), public.enforce_stock_item_limit()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_entitlements: Free / Pro / Business only (features + limits).
-- ---------------------------------------------------------------------------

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
  member_limit integer;
  has_paddle boolean;
  profile_customer text;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := case coalesce(entitlement.plan, 'free')
    when 'starter' then 'pro'
    when 'team' then 'business'
    when 'advanced' then 'business'
    else coalesce(entitlement.plan, 'free')
  end;
  pro_plus := effective in ('pro', 'business');
  member_limit := public.plan_member_limit(effective);
  has_paddle := (entitlement.subscription).paddle_subscription_id is not null;
  select paddle_customer_id into profile_customer from public.profiles where id = p_user_id;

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
      'waste_export_pdf_xlsx', pro_plus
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
