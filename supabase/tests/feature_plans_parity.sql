-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/feature_plans_parity.sql
-- Update 2.1 group 14c: tenant_private.feature_plans gives exactly the answers of
-- the old hard-coded lists (20270129120600_haccp_feature_gate.sql) for every
-- feature x plan (incl. legacy starter/team and a Paddle-less free owner), and
-- get_entitlements returns the same features object. The old logic is copied
-- into pg_temp. No fixtures survive this transaction.
begin;

-- Old tenant_private.workspace_has_feature decision, after normalize_plan.
create function pg_temp.old_has_feature(v_plan text, v_paddle_id text, p_feature text)
returns boolean language sql immutable as $$
  select case p_feature
    when 'allergens' then v_plan in ('pro', 'business')
    when 'pos_import' then v_plan in ('pro', 'business')
    when 'accounting_norms' then v_plan in ('pro', 'business')
    when 'manageSubscription' then v_plan <> 'free' and v_paddle_id is not null
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_plan in ('pro', 'business')
    when 'foodCostVariance' then v_plan in ('pro', 'business')
    when 'foodCostAlarm' then v_plan in ('pro', 'business')
    when 'food_cost_alarm' then v_plan in ('pro', 'business')
    when 'stockAlerts' then v_plan in ('pro', 'business')
    when 'stock_alerts' then v_plan in ('pro', 'business')
    when 'purchaseOrders' then v_plan in ('pro', 'business')
    when 'purchase_orders' then v_plan in ('pro', 'business')
    when 'basicReports' then v_plan in ('pro', 'business')
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_plan in ('pro', 'business')
    when 'teamMembers' then v_plan <> 'free'
    when 'waste_log' then v_plan in ('pro', 'business')
    when 'wasteLog' then v_plan in ('pro', 'business')
    when 'waste_export_csv' then v_plan in ('pro', 'business')
    when 'wasteExportCsv' then v_plan in ('pro', 'business')
    when 'waste_export_pdf_xlsx' then v_plan in ('pro', 'business')
    when 'wasteExportPdfXlsx' then v_plan in ('pro', 'business')
    when 'reviewAlerts' then v_plan in ('pro', 'business')
    when 'review_alerts' then v_plan in ('pro', 'business')
    when 'tableReservations' then v_plan in ('pro', 'business')
    when 'haccp' then v_plan in ('pro', 'business')
    else false
  end;
$$;

-- Old get_entitlements 'features' object.
create function pg_temp.old_features(effective text, has_paddle boolean)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'manageSubscription', effective <> 'free' and has_paddle,
    'schedule', p, 'priceHistory', p, 'foodCostVariance', p, 'foodCostAlarm', p,
    'stockAlerts', p, 'purchaseOrders', p, 'basicReports', p, 'prepListPdf', p,
    'stockWriteOff', p, 'stockRestock', p, 'stockInventory', p, 'teamMembers', p,
    'allergens', p, 'pos_import', p, 'accounting_norms', p, 'wasteLog', p,
    'waste_log', p, 'wasteExportCsv', p, 'waste_export_csv', p,
    'wasteExportPdfXlsx', p, 'waste_export_pdf_xlsx', p, 'reviewAlerts', p,
    'review_alerts', p, 'tableReservations', p, 'haccp', p
  )
  from (select effective in ('pro', 'business') as p) x;
$$;

do $test$
declare
  v_plan text;
  v_user uuid;
  v_ws uuid;
  v_feature text;
  v_old boolean;
  v_new boolean;
  v_ent jsonb;
  v_eff_plan text;
  v_paddle_id text;
  v_checked integer := 0;
  v_mismatch text := '';
  v_features text[];
begin
  select array_agg(distinct f) into v_features from (
    select feature as f from tenant_private.feature_plans
    union select unnest(array[
      'allergens', 'pos_import', 'accounting_norms', 'manageSubscription', 'schedule', 'priceHistory',
      'foodCostVariance', 'foodCostAlarm', 'food_cost_alarm', 'stockAlerts', 'stock_alerts',
      'purchaseOrders', 'purchase_orders', 'basicReports', 'prepListPdf', 'stockWriteOff',
      'stockRestock', 'stockInventory', 'teamMembers', 'waste_log', 'wasteLog', 'waste_export_csv',
      'wasteExportCsv', 'waste_export_pdf_xlsx', 'wasteExportPdfXlsx', 'reviewAlerts', 'review_alerts',
      'tableReservations', 'haccp',
      -- not features: must stay false
      'posImport', 'unknown', 'MANAGESUBSCRIPTION'
    ])
  ) s;

  -- 'none' = no subscription row (free, no Paddle id).
  foreach v_plan in array array['none', 'free', 'starter', 'pro', 'team', 'business'] loop
    v_user := gen_random_uuid();
    insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (v_user, v_user::text || '@parity.invalid', '{}', '{}', now(), now());
    select workspace_id into strict v_ws from public.workspace_members where user_id = v_user and role = 'owner';
    if v_plan <> 'none' then
      insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end)
      values (v_user, 'ctm_' || v_user::text, 'sub_' || v_user::text, 'pri_parity', v_plan, 'active', now() + interval '30 days');
    end if;

    -- Like the real functions: read into variables first, so a user with no
    -- billing row (zero rows) becomes NULL -> normalize_plan -> 'free'.
    v_eff_plan := null;
    v_paddle_id := null;
    select ent.plan, (ent.subscription).paddle_subscription_id
    into v_eff_plan, v_paddle_id
    from public.billing_entitlement_row(v_user) ent;
    v_eff_plan := tenant_private.normalize_plan(v_eff_plan);

    foreach v_feature in array v_features loop
      v_old := pg_temp.old_has_feature(v_eff_plan, v_paddle_id, v_feature);
      v_new := tenant_private.workspace_has_feature(v_ws, v_feature);
      v_checked := v_checked + 1;
      if v_old is distinct from v_new then
        v_mismatch := v_mismatch || format(' %s/%s old=%s new=%s;', v_plan, v_feature, v_old, v_new);
      end if;
    end loop;

    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
    v_ent := public.get_entitlements(v_user);
    if (v_ent -> 'features') is distinct from pg_temp.old_features(v_eff_plan, v_paddle_id is not null) then
      v_mismatch := v_mismatch || format(' %s/get_entitlements features=%s;', v_plan, v_ent -> 'features');
    end if;
  end loop;

  if v_mismatch <> '' then
    raise exception 'feature_plans parity failed:%', v_mismatch;
  end if;
  raise notice 'feature_plans parity: % feature x plan checks + 6 get_entitlements objects, 0 mismatches', v_checked;

  -- Grants: the table is private to definer functions.
  if has_table_privilege('authenticated', 'tenant_private.feature_plans', 'select')
     or has_table_privilege('anon', 'tenant_private.feature_plans', 'select') then
    raise exception 'tenant_private.feature_plans must not be readable by clients';
  end if;
end
$test$;

rollback;
