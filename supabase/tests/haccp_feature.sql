-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/haccp_feature.sql
-- Update 2.1 group 9: 'haccp' is Pro+ by the workspace owner's plan (legacy
-- starter = pro), and the caller's own plan never matters.
-- No fixtures survive this transaction.
begin;

do $test$
declare
  v_free uuid := gen_random_uuid();
  v_pro uuid := gen_random_uuid();
  v_starter uuid := gen_random_uuid();
  v_business uuid := gen_random_uuid();
  v_free_ws uuid;
  v_pro_ws uuid;
  v_starter_ws uuid;
  v_business_ws uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) values
    (v_free, v_free::text || '@haccp.invalid', '{}', '{}', now(), now()),
    (v_pro, v_pro::text || '@haccp.invalid', '{}', '{}', now(), now()),
    (v_starter, v_starter::text || '@haccp.invalid', '{}', '{}', now(), now()),
    (v_business, v_business::text || '@haccp.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_free_ws from public.workspace_members where user_id = v_free and role = 'owner';
  select workspace_id into strict v_pro_ws from public.workspace_members where user_id = v_pro and role = 'owner';
  select workspace_id into strict v_starter_ws from public.workspace_members where user_id = v_starter and role = 'owner';
  select workspace_id into strict v_business_ws from public.workspace_members where user_id = v_business and role = 'owner';
  insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end) values
    (v_pro, 'ctm_' || v_pro::text, 'sub_' || v_pro::text, 'pri_haccp', 'pro', 'active', now() + interval '30 days'),
    (v_starter, 'ctm_' || v_starter::text, 'sub_' || v_starter::text, 'pri_haccp', 'starter', 'active', now() + interval '30 days'),
    (v_business, 'ctm_' || v_business::text, 'sub_' || v_business::text, 'pri_haccp', 'business', 'active', now() + interval '30 days');

  -- Feature by plan.
  if tenant_private.workspace_has_feature(v_free_ws, 'haccp')
     or not tenant_private.workspace_has_feature(v_pro_ws, 'haccp')
     or not tenant_private.workspace_has_feature(v_starter_ws, 'haccp')
     or not tenant_private.workspace_has_feature(v_business_ws, 'haccp') then
    raise exception 'haccp must be Pro+ (free=false, pro/starter/business=true)';
  end if;

  -- The Pro owner is a cook in the Free workspace; the Free owner is a cook in the Pro workspace.
  insert into public.workspace_members (workspace_id, user_id, role) values
    (v_free_ws, v_pro, 'cook'),
    (v_pro_ws, v_free, 'cook');

  perform set_config('test.free', v_free::text, true);
  perform set_config('test.pro', v_pro::text, true);
  perform set_config('test.free_ws', v_free_ws::text, true);
  perform set_config('test.pro_ws', v_pro_ws::text, true);
end
$test$;

set local role authenticated;
do $test$
declare
  v_entitlements jsonb;
begin
  -- Free owner invited as a cook into a Pro workspace: allowed.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.free'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  if not public.workspace_has_feature(current_setting('test.pro_ws')::uuid, 'haccp') then
    raise exception 'cook in a Pro workspace must get haccp';
  end if;
  v_entitlements := public.get_entitlements(current_setting('test.free')::uuid);
  if (v_entitlements -> 'features' ->> 'haccp')::boolean is distinct from false then
    raise exception 'get_entitlements must report haccp=false for a Free user: %', v_entitlements -> 'features';
  end if;

  -- Pro owner acting in a Free workspace: refused, their own plan does not count.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.pro'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  if public.workspace_has_feature(current_setting('test.free_ws')::uuid, 'haccp') then
    raise exception 'own Pro plan must not unlock haccp in a Free workspace';
  end if;
  v_entitlements := public.get_entitlements(current_setting('test.pro')::uuid);
  if (v_entitlements -> 'features' ->> 'haccp')::boolean is distinct from true then
    raise exception 'get_entitlements must report haccp=true for a Pro user: %', v_entitlements -> 'features';
  end if;
end
$test$;
reset role;

rollback;
