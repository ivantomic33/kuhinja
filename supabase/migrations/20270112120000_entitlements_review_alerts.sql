-- get_entitlements: add reviewAlerts / review_alerts (Pro+).
-- 20270105130000_google_reviews added the feature to the app's PLANS but not to
-- this payload; the client schema then rejected the whole response and every
-- paid or manual plan showed as Free in the web app.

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
      'waste_export_pdf_xlsx', pro_plus,
      'reviewAlerts', pro_plus,
      'review_alerts', pro_plus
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
