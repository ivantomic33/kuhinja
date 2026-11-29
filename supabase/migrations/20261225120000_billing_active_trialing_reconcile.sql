-- Active and trialing Paddle snapshots for a mapped customer may be inserted
-- without a live paddle_checkout_authorizations row (webhook race, success-page
-- reconcile, checkout recovery). Non-entitled first inserts still require auth.
-- get_entitlements exposes profiles.paddle_customer_id when no subscription row
-- carries it yet, so the customer portal can open before the first sync lands.

create or replace function public.apply_paddle_subscription(
  p_event_id text, p_occurred_at timestamptz, p_transaction_id text, p_subscription jsonb,
  p_event_type text default 'subscription.legacy'
) returns text language plpgsql security definer set search_path = '' as $$
declare
  snapshot public.subscriptions;
  owner_id uuid;
  entitlement record;
  entitled boolean;
begin
  if exists (select from public.billing_events where id = p_event_id) then return 'duplicate'; end if;

  snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);
  snapshot.price_id := coalesce(snapshot.price_id, p_subscription ->> 'paddle_price_id');
  select id into owner_id from public.profiles where paddle_customer_id = snapshot.paddle_customer_id;
  if not found then return 'unknown_customer'; end if;
  if snapshot.user_id is not null and snapshot.user_id <> owner_id then return 'unauthorized_checkout'; end if;
  perform from auth.users where id = owner_id for key share;
  if not found then return 'unknown_customer'; end if;
  perform from public.profiles where id = owner_id
    and paddle_customer_id = snapshot.paddle_customer_id for update;
  if not found then return 'unknown_customer'; end if;

  entitled := snapshot.status in ('active', 'trialing');

  if not exists (
    select from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
      and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id
  ) then
    if p_transaction_id is not null then
      update public.paddle_checkout_authorizations set subscription_id = snapshot.paddle_subscription_id
        where transaction_id = p_transaction_id and customer_id = snapshot.paddle_customer_id
          and user_id = owner_id and price_id = snapshot.price_id
          and (subscription_id is null or subscription_id = snapshot.paddle_subscription_id);
      -- Stale or missing authorization must not block entitled snapshots for a
      -- customer already bound on profiles.
      if not found and not entitled then return 'unauthorized_checkout'; end if;
    elsif not entitled then
      return 'awaiting_checkout';
    end if;
  end if;

  if snapshot.price_id is null then
    select price_id, plan_key into snapshot.price_id, snapshot.plan_key
      from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
        and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id;
  end if;

  insert into public.billing_events(id, event_type) values (p_event_id, p_event_type)
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  insert into public.subscriptions as existing (
    user_id, paddle_customer_id, paddle_subscription_id, price_id, paddle_event_at,
    plan_key, status, current_period_start, current_period_end, trial_end, canceled_at,
    cancel_at_period_end, paid_access_plan, paid_access_until
  ) values (
    owner_id, snapshot.paddle_customer_id, snapshot.paddle_subscription_id, snapshot.price_id,
    p_occurred_at, snapshot.plan_key, snapshot.status, snapshot.current_period_start,
    snapshot.current_period_end, snapshot.trial_end,
    case when snapshot.status = 'canceled' then coalesce(snapshot.canceled_at, p_occurred_at) end,
    snapshot.cancel_at_period_end, snapshot.paid_access_plan, snapshot.paid_access_until
  )
  on conflict (paddle_subscription_id) do update set
    paddle_event_at = excluded.paddle_event_at,
    price_id = excluded.price_id,
    plan_key = excluded.plan_key,
    status = excluded.status,
    current_period_start = excluded.current_period_start,
    current_period_end = case
      when excluded.status = 'canceled' and existing.status <> 'trialing'
        then greatest(excluded.current_period_end, existing.current_period_end)
      when excluded.status = 'past_due' and existing.status <> 'trialing'
        then coalesce(excluded.current_period_end, existing.current_period_end)
      else excluded.current_period_end end,
    trial_end = excluded.trial_end,
    canceled_at = excluded.canceled_at,
    cancel_at_period_end = excluded.cancel_at_period_end,
    paid_access_plan = excluded.paid_access_plan,
    paid_access_until = excluded.paid_access_until
  where (existing.paddle_event_at is null or existing.paddle_event_at < excluded.paddle_event_at)
    and existing.user_id = excluded.user_id and existing.paddle_customer_id = excluded.paddle_customer_id;

  if found then
    select * into entitlement from public.billing_entitlement_row(owner_id);
    update public.profiles set plan = coalesce(entitlement.plan, 'free'),
      plan_expires_at = case when entitlement.grace
        then (entitlement.subscription).current_period_end + interval '72 hours'
        when entitlement.plan <> 'free' then (entitlement.subscription).current_period_end end
    where id = owner_id;
  end if;
  return 'processed';
end
$$;

revoke all on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text) to service_role;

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
  profile_customer text;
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
