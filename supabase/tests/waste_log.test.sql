begin;
select '1..1';
insert into auth.users (id, email, aud, role) values
  ('b1030000-0000-4000-8000-000000000001', 'waste-a@example.test', 'authenticated', 'authenticated'),
  ('b1030000-0000-4000-8000-000000000002', 'waste-b@example.test', 'authenticated', 'authenticated');
insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, plan_key, status)
values ('b1030000-0000-4000-8000-000000000001', 'waste_customer', 'waste_subscription', 'starter', 'active');
insert into public.ingredients (id, venue_id, name, unit, price)
select owner_id, id, 'Waste tomato', 'kg', 200
from public.venues where owner_id = 'b1030000-0000-4000-8000-000000000001';

set local "request.jwt.claim.sub" = 'b1030000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
declare
  workspace uuid;
  month_start date := date_trunc('month', now() at time zone 'Europe/Belgrade')::date;
  month_end date := (month_start + interval '1 month - 1 day')::date;
begin
  select workspace_id into strict workspace from public.workspace_members where user_id = auth.uid();
  perform public.add_waste_entry(
    p_ingredient_id => 'b1030000-0000-4000-8000-000000000001',
    p_quantity => 2, p_unit => 'kg', p_reason => 'istek'
  );
  update public.ingredients set price = 500 where id = auth.uid();
  if (select count(*) from public.waste_report(workspace, month_start, month_end)) <> 1 then
    raise exception 'Waste report did not return the recorded entry';
  end if;
  if (select cost_rsd from public.waste_log) is distinct from 400 then
    raise exception 'Waste must keep its original snapshot cost';
  end if;
  if (public.waste_report_summary(workspace, month_start, month_end) ->> 'total_net')::numeric is distinct from 400 then
    raise exception 'Monthly report did not include current waste';
  end if;
  if (public.waste_report_summary(workspace, month_end + 1, month_end + 1) ->> 'total_net')::numeric is distinct from 0 then
    raise exception 'Monthly report included waste outside its dates';
  end if;
  perform public.add_waste_correction((select id from public.waste_log where not is_correction), null);
  if (public.waste_report_summary(workspace, month_start, month_end) ->> 'total_net')::numeric is distinct from 0 then
    raise exception 'A correction did not reverse the original waste cost';
  end if;
end
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1030000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  if exists (select from public.waste_log) then
    raise exception 'Unrelated user can read the waste log';
  end if;
end
$$;

select 'ok 1 - waste cost snapshot, monthly bounds and workspace isolation';
rollback;
