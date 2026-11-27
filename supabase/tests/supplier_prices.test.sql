begin;
select '1..1';
insert into auth.users (id, email, aud, role) values
  ('b1020000-0000-4000-8000-000000000001', 'supplier-a@example.test', 'authenticated', 'authenticated'),
  ('b1020000-0000-4000-8000-000000000002', 'supplier-b@example.test', 'authenticated', 'authenticated');
insert into public.ingredients (id, venue_id, name, unit, price)
select owner_id, id, 'Oil ' || owner_id, 'l', 150
from public.venues where owner_id::text like 'b102%';
insert into public.suppliers (id, workspace_id, name)
select user_id, workspace_id, 'Supplier ' || user_id
from public.workspace_members where user_id::text like 'b102%';

set local "request.jwt.claim.sub" = 'b1020000-0000-4000-8000-000000000001';
set local role authenticated;

do $$
declare
  owner_a constant uuid := 'b1020000-0000-4000-8000-000000000001';
  owner_b constant uuid := 'b1020000-0000-4000-8000-000000000002';
  ws uuid;
  today date := (now() at time zone 'Europe/Belgrade')::date;
begin
  select workspace_id into strict ws from public.workspace_members where user_id = owner_a;
  insert into public.supplier_prices (workspace_id, ingredient_id, supplier_id, price, valid_from)
  values (ws, owner_a, owner_a, 100, today - 1),
         (ws, owner_a, owner_a, 120, today),
         (ws, owner_a, owner_a, 90, today + 1);
  if (select price from public.current_supplier_prices where ingredient_id = owner_a) is distinct from 120 then
    raise exception 'Expected latest effective quote';
  end if;
  begin
    insert into public.supplier_prices (workspace_id, ingredient_id, supplier_id, price, valid_from)
    values (ws, owner_a, owner_b, 120, today);
    raise exception 'Cross-workspace supplier quote was accepted';
  exception when foreign_key_violation then null;
  end;
end;
$$;

reset role;
set local "request.jwt.claim.sub" = 'b1020000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  if exists (select from public.current_supplier_prices) then
    raise exception 'Unrelated user can see supplier prices';
  end if;
end;
$$;

select 'ok 1 - supplier quotes follow effective dates and workspace isolation';
rollback;
