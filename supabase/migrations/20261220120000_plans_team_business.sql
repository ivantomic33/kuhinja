-- Phase 1: canonical plans; legacy Advanced is accepted only as an input.
-- Preserve the latest tenant isolation, billing timing and invitation locking.

alter table public.subscriptions drop constraint if exists subscriptions_plan_key_check;
alter table public.subscriptions drop constraint if exists subscriptions_paid_access_plan_check;
alter table public.profiles drop constraint if exists profiles_plan_check;

update public.subscriptions set plan_key = 'business' where plan_key = 'advanced';
update public.subscriptions set paid_access_plan = 'business' where paid_access_plan = 'advanced';
update public.profiles set plan = 'business' where plan = 'advanced';

alter table public.subscriptions add constraint subscriptions_plan_key_check
  check (plan_key in ('free', 'starter', 'pro', 'team', 'business'));
alter table public.subscriptions add constraint subscriptions_paid_access_plan_check
  check (paid_access_plan is null or paid_access_plan in ('starter', 'pro', 'team', 'business'));
-- Keep the unrelated legacy Premium alias; Advanced is normalized before checks.
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'starter', 'pro', 'premium', 'team', 'business'));

create or replace function public.normalize_subscription_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan_key = 'advanced' then new.plan_key := 'business'; end if;
  if new.paid_access_plan = 'advanced' then new.paid_access_plan := 'business'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_subscription_plan_input() from public, anon, authenticated;
drop trigger if exists normalize_subscription_plan_input on public.subscriptions;
create trigger normalize_subscription_plan_input
  before insert or update of plan_key, paid_access_plan on public.subscriptions
  for each row execute function public.normalize_subscription_plan_input();

create or replace function public.normalize_profile_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan = 'advanced' then new.plan := 'business'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_profile_plan_input() from public, anon, authenticated;
drop trigger if exists normalize_profile_plan_input on public.profiles;
create trigger normalize_profile_plan_input
  before insert or update of plan on public.profiles
  for each row execute function public.normalize_profile_plan_input();

create or replace function public.plan_member_limit(p_plan text)
returns integer language sql immutable set search_path = '' as $$
  select case p_plan
    when 'advanced' then 25
    when 'business' then 25
    when 'team' then 15
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;
$$;
revoke all on function public.plan_member_limit(text) from public, anon, authenticated;
grant execute on function public.plan_member_limit(text) to authenticated, service_role;


create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select case effective.plan when 'advanced' then 'business' else effective.plan end,
    s, timing.in_grace and effective.plan <> 'free'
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
  order by case effective.plan when 'business' then 4 when 'advanced' then 4 when 'team' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;

create or replace function public.schedule_rank(p_owner uuid)
returns integer language sql stable security definer set search_path = public
as $$
  select case (select plan from public.billing_entitlement_row(p_owner))
    when 'business' then 4 when 'advanced' then 4 when 'team' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end;
$$;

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
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'team', 'business');
  member_limit := public.plan_member_limit(effective);

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', (entitlement.subscription).paddle_customer_id,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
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

create or replace function tenant_private.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select public.plan_member_limit((select ent.plan from public.billing_entitlement_row(wm.user_id) ent))
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.role = 'owner'
  order by wm.created_at, wm.user_id
  limit 1;
$$;

-- Acceptance uses plan_member_limit through the shared private workspace limit.
create or replace function public.accept_workspace_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_invite public.workspace_invites%rowtype;
  v_limit integer;
  v_seats integer;
  v_workspace_id uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select i.workspace_id into v_workspace_id
  from public.workspace_invites i
  where i.token_hash = p_token_hash;

  perform from public.workspaces w where w.id = v_workspace_id for update;

  select * into v_invite
  from public.workspace_invites i
  where i.token_hash = p_token_hash and i.workspace_id = v_workspace_id
  for update;

  if not found
     or v_invite.accepted_at is not null
     or v_invite.expires_at <= now() then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  if lower(trim(v_invite.email)) is distinct from v_email then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_invite.workspace_id and wm.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  v_limit := coalesce(tenant_private.workspace_member_limit(v_invite.workspace_id), 1);

  -- The pending invitation already occupies the seat being converted to membership.
  v_seats := tenant_private.workspace_member_seat_count(v_invite.workspace_id);
  if v_seats > v_limit then
    raise exception 'MEMBER_LIMIT' using errcode = 'P0001';
  end if;

  update public.workspace_invites
  set accepted_at = now(), accepted_by = v_uid
  where id = v_invite.id
    and accepted_at is null
    and expires_at > now();

  if not found then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_uid, v_invite.role);

  return v_invite.workspace_id;
end;
$$;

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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'team', 'business');

  return case p_feature
    when 'allergens' then v_starter_plus
    when 'pos_import' then v_pro_plus
    when 'accounting_norms' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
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

create or replace function public.workspace_has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when current_setting('role') = 'service_role'
                   or public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_has_feature(p_workspace_id, p_feature)
    else false end;
$$;

-- Direct stock writes retain the same checks, extended to both new paid tiers.
drop policy if exists stock_moves_check_billing on public.stock_moves;
create policy stock_moves_check_billing on public.stock_moves as restrictive
  for insert to authenticated with check (
    (type <> 'otpis' or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'team', 'business'))
    and (type <> 'korekcija' or (select public.effective_owner_plan(auth.uid())) in ('pro', 'team', 'business'))
    and (type <> 'dopuna' or unit_cost is null
      or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'team', 'business'))
  );

-- Explicitly retain the latest RPC privileges.
revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;
revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
revoke all on function tenant_private.workspace_member_limit(uuid) from public, anon, authenticated;
revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;
revoke all on function public.accept_workspace_invite(text) from public, anon, authenticated;
grant execute on function public.accept_workspace_invite(text) to authenticated;
revoke all on function public.workspace_has_feature(uuid, text) from public, anon, authenticated;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated, service_role;
