-- Replay the additive migration over legacy rows inside a rolled-back transaction.
begin;
select '1..1';

alter table public.subscriptions disable trigger normalize_subscription_plan_input;
alter table public.profiles disable trigger normalize_profile_plan_input;
alter table public.subscriptions drop constraint subscriptions_plan_key_check;
alter table public.subscriptions drop constraint subscriptions_paid_access_plan_check;
alter table public.profiles drop constraint profiles_plan_check;

insert into auth.users (id, email, aud, role)
values ('81800000-0000-4000-8000-000000000001', 'plans-backfill@example.test', 'authenticated', 'authenticated');
insert into public.subscriptions
  (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, paid_access_plan, paid_access_until)
values ('81800000-0000-4000-8000-000000000001', 'backfill_customer', 'backfill_subscription',
  'backfill_price', 'advanced', 'active', 'advanced', now() + interval '1 day');
update public.profiles set plan = 'advanced' where id = '81800000-0000-4000-8000-000000000001';

\ir ../migrations/20261220120000_plans_team_business.sql

do $$
declare
  v_owner constant uuid := '81800000-0000-4000-8000-000000000001';
begin
  assert (select plan_key = 'business' and paid_access_plan = 'business'
    from public.subscriptions where user_id = v_owner), 'subscription backfill';
  assert (select plan = 'business' from public.profiles where id = v_owner), 'profile backfill';
  assert (select plan = 'business' from public.billing_entitlement_row(v_owner));
  assert public.schedule_rank(v_owner) = 4;
  -- The constraints themselves exclude advanced; normalization is the input boundary.
  alter table public.subscriptions disable trigger normalize_subscription_plan_input;
  alter table public.profiles disable trigger normalize_profile_plan_input;
  begin
    update public.subscriptions set plan_key = 'advanced' where user_id = v_owner;
    raise exception 'Stored legacy subscription plan allowed';
  exception when check_violation then null;
  end;
  begin
    update public.subscriptions set paid_access_plan = 'advanced' where user_id = v_owner;
    raise exception 'Stored legacy holdover allowed';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set plan = 'advanced' where id = v_owner;
    raise exception 'Stored legacy profile plan allowed';
  exception when check_violation then null;
  end;
  update public.profiles set plan = 'premium' where id = v_owner;
end $$;

select 'ok 1 - legacy data backfill and canonical storage constraints';
rollback;
