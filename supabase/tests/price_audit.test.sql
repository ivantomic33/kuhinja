begin;
select '1..1';
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('b1040000-0000-4000-8000-000000000001', 'audit-a@example.test', 'authenticated', 'authenticated', '{"full_name":"Audit Chef"}'),
  ('b1040000-0000-4000-8000-000000000002', 'audit-b@example.test', 'authenticated', 'authenticated', '{}');
insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, plan_key, status)
values ('b1040000-0000-4000-8000-000000000001', 'audit_customer', 'audit_subscription', 'pro', 'active');
insert into public.ingredients (id, venue_id, name, unit, price)
select owner_id, id, 'Audit ingredient', 'kg', 55
from public.venues where owner_id = 'b1040000-0000-4000-8000-000000000001';
insert into public.recipes (id, venue_id, name)
select owner_id, id, 'Audit recipe'
from public.venues where owner_id = 'b1040000-0000-4000-8000-000000000001';
insert into public.recipe_items (recipe_id, ingredient_id, quantity)
values ('b1040000-0000-4000-8000-000000000001', 'b1040000-0000-4000-8000-000000000001', 1);

set local "request.jwt.claim.sub" = 'b1040000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
begin
  perform public.restock_ingredient(auth.uid(), 70, null);
  if (select count(*) from public.ingredient_price_history where price = 70) <> 1
     or not exists (
       select from public.ingredient_price_history
       where price = 70 and changed_by = auth.uid() and changed_by_name = 'Audit Chef'
     ) then
    raise exception 'Restock should attribute exactly one price change to its actor';
  end if;
  begin
    insert into public.ingredient_price_history (ingredient_id, price, recorded_at)
    values (auth.uid(), 250, now() - interval '2 days');
    raise exception 'Authenticated user fabricated a price history entry';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.ingredient_price_history set changed_by = 'b1040000-0000-4000-8000-000000000002';
    raise exception 'Authenticated user rewrote attribution';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1040000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  if exists (select from public.ingredient_price_history) then
    raise exception 'Unrelated user can read price audit history';
  end if;
end
$$;

select 'ok 1 - price history captures its real actor and is workspace-scoped';
rollback;
