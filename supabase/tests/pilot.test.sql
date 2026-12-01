-- Phase 3 (updated for 20261227120100/120200, binding round 2):
-- a request is not a grant; an active manual grant (manual_entitlements,
-- where pilot_access rows were migrated) WINS over an active Paddle plan;
-- pilot_access is no longer read by billing_entitlement_row.
begin;
select '1..1';

insert into auth.users (id, email, aud, role) values
  ('c1000000-0000-4000-8000-000000000001', 'pilot-a@example.test', 'authenticated', 'authenticated'),
  ('c1000000-0000-4000-8000-000000000002', 'pilot-b@example.test', 'authenticated', 'authenticated');

do $$
declare
  v_owner constant uuid := 'c1000000-0000-4000-8000-000000000001';
  v_other constant uuid := 'c1000000-0000-4000-8000-000000000002';
  v_result jsonb;
begin
  -- A request timestamp alone does not unlock Pro.
  update public.profiles
  set pilot_requested_at = now()
  where id = v_owner;
  assert (select plan from public.billing_entitlement_row(v_owner)) is null
    or (select plan from public.billing_entitlement_row(v_owner)) = 'free',
    'request is not a grant';

  -- A legacy pilot_access row is deprecated and no longer grants anything.
  insert into public.pilot_access (user_id, plan, note)
  values (v_owner, 'pro', 'Pilot approved');
  assert coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free') = 'free',
    'pilot_access is not read after the migration';

  -- Manual grant maps to Pro with no Paddle portal.
  insert into public.manual_entitlements (user_id, plan, starts_at, reason, source)
  values (v_owner, 'pro', now() - interval '1 minute', 'Pilot approved', 'pilot_access');
  assert (select plan from public.billing_entitlement_row(v_owner)) = 'pro',
    'manual grant maps to pro';
  assert (select (subscription).paddle_subscription_id
          from public.billing_entitlement_row(v_owner)) is null,
    'pure manual grant has no paddle subscription';

  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  v_result := public.get_entitlements(v_owner);
  assert v_result ->> 'plan' = 'pro', 'get_entitlements plan is pro';
  assert (v_result #>> '{features,manageSubscription}') = 'false',
    'manageSubscription remains false for a pure manual grant';
  assert (v_result #>> '{features,pos_import}') = 'true',
    'manual grant unlocks pro features';
  reset role;

  -- An active manual grant beats a paid Starter (binding: manual wins).
  insert into public.subscriptions
    (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status)
  values (v_owner, 'pilot_customer', 'pilot_sub', 'pilot_price', 'starter', 'active');
  assert (select plan from public.billing_entitlement_row(v_owner)) = 'pro',
    'active manual grant wins over paid starter';
  set local role authenticated;
  v_result := public.get_entitlements(v_owner);
  assert (v_result #>> '{features,manageSubscription}') = 'true',
    'manageSubscription stays true while a paddle subscription exists';
  reset role;

  -- After expiry the Paddle plan returns.
  update public.manual_entitlements set ends_at = now() - interval '1 second', starts_at = now() - interval '2 minutes'
  where user_id = v_owner;
  assert (select plan from public.billing_entitlement_row(v_owner)) = 'starter',
    'paddle plan returns after the manual grant expires';

  -- Authenticated users cannot insert their own grant.
  perform set_config('request.jwt.claim.sub', v_other::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  begin
    insert into public.manual_entitlements (user_id, plan, reason) values (v_other, 'pro', 'self');
    raise exception 'authenticated insert into manual_entitlements succeeded';
  exception
    when insufficient_privilege or check_violation or not_null_violation then null;
    when others then
      if sqlerrm = 'authenticated insert into manual_entitlements succeeded' then raise;
      end if;
  end;
  begin
    insert into public.pilot_access (user_id, plan) values (v_other, 'pro');
    raise exception 'authenticated insert into pilot_access succeeded';
  exception
    when insufficient_privilege or check_violation or not_null_violation then null;
    when others then
      if sqlerrm = 'authenticated insert into pilot_access succeeded' then raise;
      end if;
  end;
  reset role;
end $$;

rollback;
