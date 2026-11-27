begin;
select '1..1';
insert into auth.users (id, email, aud, role) values
  ('b1060000-0000-4000-8000-000000000001', 'stripe-owner@example.test', 'authenticated', 'authenticated'),
  ('b1060000-0000-4000-8000-000000000002', 'stripe-other@example.test', 'authenticated', 'authenticated');

set local role service_role;
do $$
declare
  owner_id constant uuid := 'b1060000-0000-4000-8000-000000000001';
  snapshot constant jsonb := '{"stripe_subscription_id":"sub_SqlFixture","status":"active"}';
begin
  assert public.apply_stripe_subscription_event('evt_SqlFirst', 'customer.subscription.created', now(),
    'cus_SqlFixture', owner_id, null, snapshot) = 'processed';
  assert public.apply_stripe_subscription_event('evt_SqlFirst', 'customer.subscription.created', now(),
    'cus_SqlFixture', owner_id, null, snapshot) = 'duplicate';
  assert public.apply_stripe_subscription_event('evt_SqlSameSecond', 'customer.subscription.updated', now(),
    'cus_SqlFixture', null, null, snapshot || '{"cancel_at_period_end":true}') = 'processed';
  assert (select cancel_at_period_end from public.subscriptions where stripe_customer_id = 'cus_SqlFixture');
  assert public.apply_stripe_subscription_event('evt_SqlCancel', 'customer.subscription.deleted', now() + interval '2 seconds',
    'cus_SqlFixture', null, null, snapshot || '{"status":"canceled"}') = 'processed';
  assert public.apply_stripe_subscription_event('evt_SqlOlder', 'customer.subscription.updated', now() + interval '1 second',
    'cus_SqlFixture', null, null, snapshot) = 'ignored';
  assert (select count(*) from public.subscriptions where stripe_customer_id = 'cus_SqlFixture') = 1;
  assert (select status from public.subscriptions where stripe_customer_id = 'cus_SqlFixture') = 'canceled';
end
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1060000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  assert not exists (select from public.subscriptions where stripe_customer_id = 'cus_SqlFixture');
  begin
    perform public.apply_stripe_subscription_event('evt_SqlForbidden', 'customer.subscription.created', now(),
      'cus_SqlFixture', auth.uid(), null, '{}');
    raise exception 'Webhook RPC can be called by authenticated users';
  exception when insufficient_privilege then null;
  end;
end
$$;

select 'ok 1 - Stripe event replay, ordering and private subscription status';
rollback;
