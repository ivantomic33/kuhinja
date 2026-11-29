-- Run with supabase test db against a local migrated database.
begin;
select '1..1';

insert into auth.users (id, email, aud, role)
values ('81700000-0000-4000-8000-000000000001', 'plans-owner@example.test', 'authenticated', 'authenticated');
insert into auth.users (id, email, aud, role)
select md5('plans-invitee-' || n)::uuid, 'plans-invitee-' || n || '@example.test', 'authenticated', 'authenticated'
from generate_series(1, 25) n;

insert into public.subscriptions
  (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status)
values ('81700000-0000-4000-8000-000000000001', 'plans_customer', 'plans_subscription', 'plans_price', 'advanced', 'active');

do $$
declare
  v_owner constant uuid := '81700000-0000-4000-8000-000000000001';
  v_workspace uuid;
  v_plan text;
  v_plans text[] := array['free', 'starter', 'pro', 'team', 'business'];
  v_limits integer[] := array[1, 3, 10, 15, 25];
  v_result jsonb;
  v_i integer;
  v_n integer;
begin
  select workspace_id into strict v_workspace from public.workspace_members
  where user_id = v_owner and role = 'owner';
  assert (select plan_key = 'business' from public.subscriptions where user_id = v_owner), 'legacy insert normalization';
  update public.subscriptions set paid_access_plan = 'advanced', paid_access_until = now() + interval '1 day'
    where user_id = v_owner;
  update public.profiles set plan = 'advanced' where id = v_owner;
  assert (select paid_access_plan = 'business' from public.subscriptions where user_id = v_owner), 'legacy holdover normalization';
  assert (select plan = 'business' from public.profiles where id = v_owner), 'legacy profile normalization';
  assert public.plan_member_limit('advanced') = 25;
  assert public.plan_member_limit(null) = 1;
  assert public.plan_member_limit('invalid') = 1;
  update public.subscriptions set plan_key = 'starter' where user_id = v_owner;
  assert (select plan = 'business' from public.billing_entitlement_row(v_owner)), 'held Business access';
  update public.subscriptions set paid_access_until = now() - interval '1 second' where user_id = v_owner;
  assert (select plan = 'starter' from public.billing_entitlement_row(v_owner)), 'expired holdover';
  update public.subscriptions set plan_key = 'advanced' where user_id = v_owner;
  assert (select plan_key = 'business' from public.subscriptions where user_id = v_owner), 'legacy update normalization';
  update public.subscriptions set status = 'past_due', current_period_end = now() - interval '71 hours' where user_id = v_owner;
  assert (select plan = 'business' and grace from public.billing_entitlement_row(v_owner)), 'grace access';
  update public.subscriptions set current_period_end = now() - interval '72 hours' where user_id = v_owner;
  assert (select plan = 'free' and not grace from public.billing_entitlement_row(v_owner)), 'expired grace';
  update public.subscriptions set status = 'canceled', current_period_end = now() + interval '1 day' where user_id = v_owner;
  assert (select plan = 'business' from public.billing_entitlement_row(v_owner)), 'paid cancellation';
  update public.subscriptions set current_period_end = now() - interval '1 second' where user_id = v_owner;
  assert (select plan = 'free' from public.billing_entitlement_row(v_owner)), 'expired cancellation';
  update public.subscriptions set status = 'active' where user_id = v_owner;
  update public.subscriptions set paid_access_plan = null, paid_access_until = null where user_id = v_owner;

  for v_i in 1..5 loop
    v_plan := v_plans[v_i];
    update public.subscriptions set plan_key = v_plan where user_id = v_owner;
    assert public.plan_member_limit(v_plan) = v_limits[v_i], 'shared seat limit';
    assert public.schedule_rank(v_owner) = v_i - 1, 'schedule rank';
    assert tenant_private.workspace_member_limit(v_workspace) = v_limits[v_i], 'workspace seat limit';
    perform set_config('request.jwt.claim.sub', v_owner::text, true);
    set local role authenticated;
    v_result := public.get_entitlements(v_owner);
    assert v_result ->> 'plan' = v_plan;
    assert (v_result #>> '{limits,members}')::integer = v_limits[v_i];
    assert v_result #> '{limits,locations}' = case when v_plan = 'business' then 'null'::jsonb else '1'::jsonb end;
    assert (v_result #>> '{features,allergens}')::boolean = (v_i >= 2);
    assert (v_result #>> '{features,pos_import}')::boolean = (v_i >= 3);
    assert (v_result #>> '{features,accounting_norms}')::boolean = (v_i >= 3);
    assert public.workspace_has_feature(v_workspace, 'allergens') = (v_i >= 2);
    assert public.workspace_has_feature(v_workspace, 'pos_import') = (v_i >= 3);
    assert public.workspace_has_feature(v_workspace, 'accounting_norms') = (v_i >= 3);
    assert not public.workspace_has_feature(v_workspace, 'unknown');
    reset role;

    delete from public.workspace_invites where workspace_id = v_workspace;
    delete from public.workspace_members where workspace_id = v_workspace and user_id <> v_owner;
    -- Pending invites reserve seats. The owner occupies the first seat.
    for v_n in 1..v_limits[v_i] - 1 loop
      set local role authenticated;
      insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
      values (v_workspace, 'plans-invitee-' || v_n || '@example.test', 'cook',
        md5(v_plan || v_n), now() + interval '1 day');
      reset role;
    end loop;
    set local role authenticated;
    begin
      insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
      values (v_workspace, 'plans-invitee-25@example.test', 'cook', md5(v_plan || 'overflow'), now() + interval '1 day');
      raise exception 'Over-limit invitation allowed';
    exception when sqlstate 'P0001' then
      if sqlerrm <> 'MEMBER_LIMIT' then raise; end if;
    end;
    reset role;
    if v_i > 1 then
      perform set_config('request.jwt.claim.sub', md5('plans-invitee-1')::uuid::text, true);
      set local role authenticated;
      assert public.accept_workspace_invite(md5(v_plan || '1')) = v_workspace, 'accept reserved seat at limit';
      reset role;
      -- An administrator-created extra invite must still fail admission.
      insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
      values (v_workspace, 'plans-invitee-25@example.test', 'cook', md5(v_plan || 'overflow'), now() + interval '1 day');
      perform set_config('request.jwt.claim.sub', md5('plans-invitee-25')::uuid::text, true);
      set local role authenticated;
      begin
        perform public.accept_workspace_invite(md5(v_plan || 'overflow'));
        raise exception 'Over-limit acceptance allowed';
      exception when sqlstate 'P0001' then
        if sqlerrm <> 'MEMBER_LIMIT' then raise; end if;
      end;
      reset role;
    end if;
  end loop;

  perform set_config('request.jwt.claim.sub', md5('plans-invitee-25')::uuid::text, true);
  set local role authenticated;
  assert not public.workspace_has_feature(v_workspace, 'pos_import'), 'nonmember denied';
  begin
    perform public.get_entitlements(v_owner);
    raise exception 'Cross-user entitlements allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  set local role service_role;
  assert public.workspace_has_feature(v_workspace, 'pos_import'), 'service-role job retains access';
  reset role;
end $$;

select 'ok 1 - canonical plans, legacy input, features, ranks and reserved-seat admission';
rollback;
