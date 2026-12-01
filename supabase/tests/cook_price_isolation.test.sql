-- Redesign PR 2 (§6.3, §16): a cook reads recipes / ingredients only through the
-- cook RPCs, which never return money; a chef keeps full rows.
-- Run against a local migrated database (ROLLBACK at the end).
begin;
select '1..1';

insert into auth.users (id, email, aud, role)
values ('c0000000-0000-4000-8000-000000000001', 'cpi-owner@example.test', 'authenticated', 'authenticated'),
       ('c0000000-0000-4000-8000-000000000002', 'cpi-cook@example.test', 'authenticated', 'authenticated'),
       ('c0000000-0000-4000-8000-000000000003', 'cpi-chef@example.test', 'authenticated', 'authenticated'),
       ('c0000000-0000-4000-8000-000000000004', 'cpi-other@example.test', 'authenticated', 'authenticated');

insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status)
values ('c0000000-0000-4000-8000-000000000001', 'cpi_customer', 'cpi_subscription', 'cpi_price', 'pro', 'active');

insert into public.venues (id, owner_id, name)
values ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Lokal CPI');

insert into public.workspace_members (workspace_id, user_id, role)
select v.workspace_id, m.user_id, m.role
from public.venues v
cross join (values ('c0000000-0000-4000-8000-000000000002'::uuid, 'cook'),
                   ('c0000000-0000-4000-8000-000000000003'::uuid, 'chef')) as m(user_id, role)
where v.id = 'c1000000-0000-4000-8000-000000000001';

insert into public.ingredients (id, venue_id, name, unit, price)
values ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'Brašno', 'kg', 111.11),
       ('c2000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'Jaja', 'kom', 22.22);
insert into public.ingredient_allergens (ingredient_id, allergen_code)
values ('c2000000-0000-4000-8000-000000000001', 'gluten'),
       ('c2000000-0000-4000-8000-000000000002', 'jaja');

insert into public.recipes (id, venue_id, name, description, portions, selling_price, selling_price_net)
values ('c3000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'Palačinke', 'Umutiti.', 4, 999, 850);
insert into public.recipe_items (recipe_id, ingredient_id, quantity)
values ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 0.5),
       ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 3);

insert into public.stock_levels (venue_id, ingredient_id, qty, min_qty)
values ('c1000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 0, 2),
       ('c1000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 4, 10);

do $$
declare
  v_ws uuid := (select workspace_id from public.venues where id = 'c1000000-0000-4000-8000-000000000001');
  v_recipe constant uuid := 'c3000000-0000-4000-8000-000000000001';
  v_venue constant uuid := 'c1000000-0000-4000-8000-000000000001';
  v_row record;
  v_json text;
  v_n integer;
  v_failed boolean;
begin
  -- ---------------- cook ----------------
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000002', true);
  set local role authenticated;

  if (select count(*) from public.recipes) <> 0 then raise exception 'cook reads recipes'; end if;
  if (select count(*) from public.recipe_items) <> 0 then raise exception 'cook reads recipe_items'; end if;
  if (select count(*) from public.ingredients) <> 0 then raise exception 'cook reads ingredients'; end if;
  if (select count(*) from public.ingredient_price_history) <> 0 then raise exception 'cook reads price history'; end if;
  if (select count(*) from public.recipe_sales) <> 0 then raise exception 'cook reads recipe_sales'; end if;
  if (select count(*) from public.stock_moves) <> 0 then raise exception 'cook reads stock_moves'; end if;
  if (select count(*) from public.recipe_cost_snapshot) <> 0 then raise exception 'cook reads cost snapshot'; end if;
  if (select count(*) from public.alerts) <> 0 then raise exception 'cook reads alerts'; end if;
  if (select count(*) from public.waste_entries) <> 0 then raise exception 'cook reads waste'; end if;
  -- Kept for cooks: stock levels (no money) and the venue.
  if (select count(*) from public.stock_levels where venue_id = v_venue) <> 2 then raise exception 'cook lost stock_levels'; end if;
  if not exists (select 1 from public.venues where id = v_venue) then raise exception 'cook lost venues'; end if;

  select count(*) into v_n from public.cook_recipes(v_ws);
  if v_n <> 1 then raise exception 'cook_recipes rows: %', v_n; end if;
  select * into v_row from public.cook_recipes(v_ws);
  if v_row.ingredient_count <> 2 or v_row.allergens <> array['gluten', 'jaja'] or v_row.portions <> 4 then
    raise exception 'cook_recipes values: %', row_to_json(v_row);
  end if;
  select row_to_json(r)::text into v_json from public.cook_recipes(v_ws) r;
  if v_json ~* '(price|cost|selling|999|850|111\.11)' then raise exception 'cook_recipes leaks money: %', v_json; end if;

  select row_to_json(d)::text into v_json from public.cook_recipe_detail(v_recipe) d;
  if v_json is null or v_json !~ 'Brašno' or v_json !~ 'Umutiti' then raise exception 'cook_recipe_detail missing data: %', v_json; end if;
  if v_json ~* '(price|cost|selling|waste|999|850|111\.11|22\.22)' then raise exception 'cook_recipe_detail leaks money: %', v_json; end if;

  select json_agg(o)::text into v_json from public.cook_ingredient_options(v_ws) o;
  if v_json !~ 'Brašno' or v_json ~* '(price|111\.11)' then raise exception 'cook_ingredient_options: %', v_json; end if;

  select count(*) into v_n from public.cook_shortages(v_venue);
  if v_n <> 2 then raise exception 'cook_shortages rows: %', v_n; end if;
  if (select status from public.cook_shortages(v_venue) where name = 'Brašno') <> 'nestalo'
     or (select status from public.cook_shortages(v_venue) where name = 'Jaja') <> 'nisko' then
    raise exception 'cook_shortages status';
  end if;

  -- Audited definer functions now require chef.
  begin
    perform public.refresh_recipe_cost_snapshot(v_recipe);
    v_failed := false;
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'cook can refresh the cost snapshot'; end if;
  begin
    perform public.normativ_sales(v_venue, current_date - 7, current_date);
    v_failed := false;
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'cook can read normativ_sales'; end if;

  -- ---------------- other user (not a member) ----------------
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000004', true);
  begin
    perform public.cook_recipes(v_ws);
    v_failed := false;
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'outsider can call cook_recipes'; end if;
  begin
    perform public.cook_recipe_detail(v_recipe);
    v_failed := false;
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'outsider can call cook_recipe_detail'; end if;
  begin
    perform public.cook_shortages(v_venue);
    v_failed := false;
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'outsider can call cook_shortages'; end if;

  -- ---------------- chef ----------------
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000003', true);
  if (select count(*) from public.recipes) <> 1 then raise exception 'chef lost recipes'; end if;
  if (select selling_price from public.recipes where id = v_recipe) <> 999 then raise exception 'chef lost prices'; end if;
  if (select count(*) from public.ingredients where price > 0) <> 2 then raise exception 'chef lost ingredients'; end if;
  if (select count(*) from public.recipe_items) <> 2 then raise exception 'chef lost recipe_items'; end if;
  perform public.refresh_recipe_cost_snapshot(v_recipe);
  if (select count(*) from public.cook_recipes(v_ws)) <> 1 then raise exception 'chef cannot use cook_recipes'; end if;

  reset role;
end
$$;

-- anon has no access to the cook RPCs.
do $$
begin
  if has_function_privilege('anon', 'public.cook_recipes(uuid)', 'execute')
     or has_function_privilege('anon', 'public.cook_recipe_detail(uuid)', 'execute')
     or has_function_privilege('anon', 'public.cook_shortages(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.cook_recipe_allergen_codes(uuid, uuid)', 'execute') then
    raise exception 'cook RPC grants too wide';
  end if;
end
$$;

select 'ok 1 - cook price isolation';
rollback;
