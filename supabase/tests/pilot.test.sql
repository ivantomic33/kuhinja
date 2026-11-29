-- Phase 3: request is not a grant; paid access beats a pilot row.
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

  -- Manual grant (service role) maps to Pro with no Paddle portal.
  insert into public.pilot_access (user_id, plan, note)
  values (v_owner, 'pro', 'Pilot approved');
  assert (select plan from public.billing_entitlement_row(v_owner)) = 'pro',
    'pilot grant maps to pro';
  assert (select (subscription).paddle_subscription_id
          from public.billing_entitlement_row(v_owner)) is null,
    'pure pilot has no paddle subscription';

  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  v_result := public.get_entitlements(v_owner);
  assert v_result ->> 'plan' = 'pro', 'get_entitlements plan is pro';
  assert (v_result #>> '{features,manageSubscription}') = 'false',
    'manageSubscription remains false for pure pilot';
  assert (v_result #>> '{features,pos_import}') = 'true',
    'pilot unlocks pro features';
  reset role;

  -- Paid Starter beats an active Pro pilot grant.
  insert into public.subscriptions
    (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status)
  values (v_owner, 'pilot_customer', 'pilot_sub', 'pilot_price', 'starter', 'active');
  assert (select plan from public.billing_entitlement_row(v_owner)) = 'starter',
    'paid package always beats pilot';

  -- Authenticated users cannot insert their own grant.
  perform set_config('request.jwt.claim.sub', v_other::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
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
