-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/plan_limits.sql
-- Update 2.1 group 4: Free caps per workspace, venue cap, no REST venue insert,
-- manager in a Pro workspace is not capped, workspace cap, starter = pro, and
-- effective_owner_plan is still no oracle. No fixtures survive this transaction.
begin;

do $test$
declare
  v_free uuid := gen_random_uuid();
  v_owner uuid := gen_random_uuid();
  v_manager uuid := gen_random_uuid();
  v_starter uuid := gen_random_uuid();
  v_free_ws uuid;
  v_pro_ws uuid;
  v_starter_ws uuid;
  v_venue1 uuid;
  v_venue2 uuid;
  v_pro_venue uuid;
begin
  if has_table_privilege('authenticated', 'public.venues', 'insert')
     or has_table_privilege('anon', 'public.venues', 'insert') then
    raise exception 'clients must not insert venues directly';
  end if;
  if has_function_privilege('authenticated', 'tenant_private.workspace_effective_plan(uuid)', 'execute')
     or has_function_privilege('anon', 'tenant_private.workspace_effective_plan(uuid)', 'execute')
     or has_function_privilege('authenticated', 'tenant_private.normalize_plan(text)', 'execute')
     or has_function_privilege('anon', 'public.ensure_default_venue(text)', 'execute') then
    raise exception 'internal plan functions must stay private';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) values
    (v_free, v_free::text || '@limits.invalid', '{}', '{}', now(), now()),
    (v_owner, v_owner::text || '@limits.invalid', '{}', '{}', now(), now()),
    (v_manager, v_manager::text || '@limits.invalid', '{}', '{}', now(), now()),
    (v_starter, v_starter::text || '@limits.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_free_ws from public.workspace_members where user_id = v_free and role = 'owner';
  select workspace_id into strict v_pro_ws from public.workspace_members where user_id = v_owner and role = 'owner';
  select workspace_id into strict v_starter_ws from public.workspace_members where user_id = v_starter and role = 'owner';
  select id into strict v_venue1 from public.venues where workspace_id = v_free_ws;
  select id into strict v_pro_venue from public.venues where workspace_id = v_pro_ws;

  insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end) values
    (v_owner, 'ctm_' || v_owner::text, 'sub_' || v_owner::text, 'pri_limits', 'pro', 'active', now() + interval '30 days'),
    (v_starter, 'ctm_' || v_starter::text, 'sub_' || v_starter::text, 'pri_limits', 'starter', 'active', now() + interval '30 days');
  insert into public.workspace_members (workspace_id, user_id, role) values (v_pro_ws, v_manager, 'manager');

  -- Venue cap: a Free workspace keeps one venue.
  begin
    insert into public.venues (owner_id, name, workspace_id) values (v_free, 'Drugi', v_free_ws);
    raise exception 'second venue accepted on Free';
  exception when others then
    if sqlerrm not like 'LIMIT_REACHED:VENUE_LIMIT%' then raise; end if;
  end;

  -- Legacy data: a Free workspace that already has two venues still shares one cap.
  alter table public.venues disable trigger venues_venue_limit;
  insert into public.venues (owner_id, name, workspace_id) values (v_free, 'Legacy', v_free_ws) returning id into v_venue2;
  alter table public.venues enable trigger venues_venue_limit;
  insert into public.ingredients (venue_id, workspace_id, name, unit, price)
  select case when n % 2 = 0 then v_venue1 else v_venue2 end, v_free_ws, 'Free ' || n, 'kg', 1
  from generate_series(1, 25) n;
  begin
    insert into public.ingredients (venue_id, name, unit, price) values (v_venue2, 'Free 26', 'kg', 1);
    raise exception '26th ingredient accepted across two Free venues';
  exception when others then
    if sqlerrm not like 'LIMIT_REACHED:FREE_LIMIT_INGREDIENTS%' then raise; end if;
  end;

  -- Starter is Pro everywhere.
  if not tenant_private.workspace_has_feature(v_starter_ws, 'allergens')
     or not tenant_private.workspace_has_feature(v_starter_ws, 'tableReservations')
     or tenant_private.workspace_effective_plan(v_starter_ws) <> 'pro' then
    raise exception 'starter must get every Pro feature';
  end if;

  perform set_config('test.free', v_free::text, true);
  perform set_config('test.free_ws', v_free_ws::text, true);
  perform set_config('test.venue1', v_venue1::text, true);
  perform set_config('test.owner', v_owner::text, true);
  perform set_config('test.manager', v_manager::text, true);
  perform set_config('test.starter', v_starter::text, true);
  perform set_config('test.pro_ws', v_pro_ws::text, true);
  perform set_config('test.pro_venue', v_pro_venue::text, true);
end
$test$;

set local role authenticated;

-- Free user: no REST venue insert, ensure_default_venue returns the existing venue,
-- at most 3 owned workspaces.
do $test$
declare
  v_free uuid := current_setting('test.free')::uuid;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_free, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  begin
    insert into public.venues (owner_id, name, workspace_id) values (v_free, 'REST', current_setting('test.free_ws')::uuid);
    raise exception 'REST venue insert accepted';
  exception when insufficient_privilege then null;
  end;
  if public.ensure_default_venue('Novi') <> current_setting('test.venue1')::uuid then
    raise exception 'ensure_default_venue must return the existing venue';
  end if;

  perform public.create_workspace('Drugi');
  perform public.create_workspace('Treci');
  begin
    perform public.create_workspace('Cetvrti');
    raise exception 'fourth owned workspace accepted';
  exception when others then
    if sqlerrm <> 'WORKSPACE_LIMIT' then raise; end if;
  end;

  -- No plan oracle: someone else's plan reads as free.
  if public.effective_owner_plan(current_setting('test.owner')::uuid) <> 'free' then
    raise exception 'effective_owner_plan leaked another user''s plan';
  end if;
end
$test$;

-- Manager in a Pro workspace is not held to the Free caps.
do $test$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.manager'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  insert into public.ingredients (venue_id, workspace_id, name, unit, price)
  select current_setting('test.pro_venue')::uuid, current_setting('test.pro_ws')::uuid, 'Pro ' || n, 'kg', 1
  from generate_series(1, 26) n;
end
$test$;

-- Starter owner reads Pro entitlements, including tableReservations.
do $test$
declare
  v_ent jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.starter'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  v_ent := public.get_entitlements(current_setting('test.starter')::uuid);
  if v_ent ->> 'plan' <> 'pro' or not (v_ent -> 'features' ->> 'tableReservations')::boolean
     or not (v_ent -> 'features' ->> 'allergens')::boolean then
    raise exception 'starter entitlements are not Pro: %', v_ent;
  end if;
end
$test$;

reset role;
rollback;
