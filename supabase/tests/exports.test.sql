begin;
select '1..1';

insert into auth.users (id, email, aud, role) values
  ('b1010000-0000-4000-8000-000000000001', 'export-a@example.test', 'authenticated', 'authenticated'),
  ('b1010000-0000-4000-8000-000000000002', 'export-b@example.test', 'authenticated', 'authenticated');

insert into public.ingredients (venue_id, name, unit, price)
select id, 'Export ' || owner_id, 'kg', 200
from public.venues where owner_id in (
  'b1010000-0000-4000-8000-000000000001', 'b1010000-0000-4000-8000-000000000002'
);

insert into public.recipes (venue_id, name)
select id, 'Export ' || owner_id from public.venues where owner_id in (
  'b1010000-0000-4000-8000-000000000001', 'b1010000-0000-4000-8000-000000000002'
);

insert into public.recipe_items (recipe_id, ingredient_id, quantity)
select r.id, i.id, 0.5 from public.recipes r join public.ingredients i using (venue_id)
where r.name = i.name and r.name like 'Export b101%';

set local "request.jwt.claim.sub" = 'b1010000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
begin
  if (select count(*) from public.ingredient_export_rows where name like 'Export b101%') <> 1
     or (select count(*) from public.recipe_export_rows where name like 'Export b101%') <> 1
     or not exists (
       select from public.recipe_export_rows
       where name = 'Export b1010000-0000-4000-8000-000000000001'
         and recipe_items @> '[{"quantity": 0.5, "ingredients": {"price": 200}}]'
     ) then
    raise exception 'Export projections must respect workspace RLS and include recipe items';
  end if;
end
$$;

select 'ok 1 - export projections follow workspace policies';
rollback;
