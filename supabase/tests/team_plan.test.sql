begin;
select '1..1';
insert into auth.users (id, email, aud, role) values
  ('b1050000-0000-4000-8000-000000000001', 'team-owner@example.test', 'authenticated', 'authenticated'),
  ('b1050000-0000-4000-8000-000000000002', 'team-viewer@example.test', 'authenticated', 'authenticated'),
  ('b1050000-0000-4000-8000-000000000003', 'team-other@example.test', 'authenticated', 'authenticated');
insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, plan_key, status)
values ('b1050000-0000-4000-8000-000000000001', 'team_customer', 'team_subscription', 'starter', 'active');

insert into public.ingredients (id, venue_id, name, unit, price)
select owner_id, id, 'Shared ingredient', 'kg', 100 from public.venues
where owner_id = 'b1050000-0000-4000-8000-000000000001';

set local "request.jwt.claim.sub" = 'b1050000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
declare
  workspace uuid;
begin
  select workspace_id into strict workspace from public.workspace_members where user_id = auth.uid();
  perform public.create_workspace_invite(workspace, 'team-viewer@example.test', 'viewer', repeat('a', 64));
  -- The invitee may consume a reserved seat even when all seats are reserved.
  perform public.create_workspace_invite(workspace, 'team-other@example.test', 'chef', repeat('b', 64));
end
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1050000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare
  workspace uuid;
  shared_id constant uuid := 'b1050000-0000-4000-8000-000000000001';
begin
  workspace := public.accept_workspace_invite(repeat('a', 64));
  if not public.is_member(workspace, 'viewer') or public.is_member(workspace, 'cook')
     or not exists (select from public.ingredients where id = shared_id) then
    raise exception 'Accepted viewer must have read access only';
  end if;
  update public.ingredients set price = 50 where id = shared_id;
  if found then raise exception 'Viewer can write shared ingredients'; end if;
  begin
    insert into public.workspace_members (workspace_id, user_id, role) values (workspace, auth.uid(), 'owner');
    raise exception 'Viewer has direct membership write privileges';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1050000-0000-4000-8000-000000000003';
set local role authenticated;
do $$
begin
  if exists (select from public.ingredients where id = 'b1050000-0000-4000-8000-000000000001') then
    raise exception 'An outstanding invitation must not grant workspace access';
  end if;
end
$$;

select 'ok 1 - team seat reservation, viewer access and membership isolation';
rollback;
