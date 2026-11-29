-- Phase 11: POS import apply/undo, RLS, server-side quantities
begin;
select '1..1';

insert into auth.users (id, email, aud, role)
values
  ('c1111111-1111-4111-8111-111111111111', 'pos-pro@example.test', 'authenticated', 'authenticated'),
  ('c2222222-2222-4222-8222-222222222222', 'pos-starter@example.test', 'authenticated', 'authenticated'),
  ('c3333333-3333-4333-8333-333333333333', 'pos-other@example.test', 'authenticated', 'authenticated');

insert into public.subscriptions (
  user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status
)
values
  ('c1111111-1111-4111-8111-111111111111', 'pos_pro_cust', 'pos_pro_sub', 'fixture_price', 'pro', 'active'),
  ('c2222222-2222-4222-8222-222222222222', 'pos_st_cust', 'pos_st_sub', 'fixture_price', 'starter', 'active'),
  ('c3333333-3333-4333-8333-333333333333', 'pos_ot_cust', 'pos_ot_sub', 'fixture_price', 'pro', 'active');

insert into public.venues (id, owner_id, name)
values
  ('d1111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'POS Pro Venue'),
  ('d2222222-2222-4222-8222-222222222222', 'c2222222-2222-4222-8222-222222222222', 'POS Starter Venue'),
  ('d3333333-3333-4333-8333-333333333333', 'c3333333-3333-4333-8333-333333333333', 'POS Other Venue');

update public.venues v
set workspace_id = wm.workspace_id
from public.workspace_members wm
where v.owner_id = wm.user_id
  and wm.role = 'owner'
  and v.workspace_id is null;

insert into public.ingredients (id, venue_id, name, unit, price)
values
  ('e1111111-1111-4111-8111-111111111111', 'd1111111-1111-4111-8111-111111111111', 'POS Brašno', 'kg', 80),
  ('e2222222-2222-4222-8222-222222222222', 'd1111111-1111-4111-8111-111111111111', 'POS So', 'kg', 40);

update public.ingredients i
set workspace_id = v.workspace_id
from public.venues v
where i.venue_id = v.id and i.workspace_id is null;

insert into public.recipes (id, venue_id, name, portions, selling_price)
values
  ('f1111111-1111-4111-8111-111111111111', 'd1111111-1111-4111-8111-111111111111', 'POS Hleb', 1, 120);

update public.recipes r
set workspace_id = v.workspace_id
from public.venues v
where r.venue_id = v.id and r.workspace_id is null;

insert into public.recipe_items (recipe_id, ingredient_id, quantity)
values
  ('f1111111-1111-4111-8111-111111111111', 'e1111111-1111-4111-8111-111111111111', 0.2),
  ('f1111111-1111-4111-8111-111111111111', 'e2222222-2222-4222-8222-222222222222', 0.01);

insert into public.stock_levels (venue_id, ingredient_id, qty, min_qty, used_today, used_on)
select
  'd1111111-1111-4111-8111-111111111111',
  i.id,
  10,
  1,
  0,
  (timezone('Europe/Belgrade', now()))::date
from public.ingredients i
where i.venue_id = 'd1111111-1111-4111-8111-111111111111';

update public.stock_levels s
set workspace_id = v.workspace_id
from public.venues v
where s.venue_id = v.id and s.workspace_id is null;

-- Starter owner cannot apply
set local role authenticated;
set local "request.jwt.claim.sub" = 'c2222222-2222-4222-8222-222222222222';
set local "request.jwt.claims" = '{"sub":"c2222222-2222-4222-8222-222222222222","role":"authenticated"}';

do $$
begin
  begin
    perform public.apply_pos_import(
      'd2222222-2222-4222-8222-222222222222',
      (timezone('Europe/Belgrade', now()))::date,
      'starter.csv',
      repeat('a', 64),
      jsonb_build_array(
        jsonb_build_object(
          'pos_name', 'Hleb',
          'recipe_id', 'f1111111-1111-4111-8111-111111111111',
          'portions', 1
        )
      ),
      '[]'::jsonb
    );
    raise exception 'starter allowed pos import';
  exception
    when others then
      if position('UPGRADE_REQUIRED' in sqlerrm) = 0
         and position('Access denied' in sqlerrm) = 0
         and position('VENUE_NOT_FOUND' in sqlerrm) = 0
         and position('RECIPE_NOT_FOUND' in sqlerrm) = 0 then
        raise;
      end if;
  end;
end;
$$;

-- Pro owner applies import; server computes qty from recipe_items
set local "request.jwt.claim.sub" = 'c1111111-1111-4111-8111-111111111111';
set local "request.jwt.claims" = '{"sub":"c1111111-1111-4111-8111-111111111111","role":"authenticated"}';

do $$
declare
  v_result jsonb;
  v_import uuid;
  v_sale uuid;
  v_qty numeric;
  v_moves int;
  v_sales int;
  v_map int;
  v_sha text := repeat('b', 64);
begin
  v_result := public.apply_pos_import(
    'd1111111-1111-4111-8111-111111111111',
    (timezone('Europe/Belgrade', now()))::date,
    'dnevni.csv',
    v_sha,
    jsonb_build_array(
      jsonb_build_object(
        'pos_name', 'Hleb kasa',
        'recipe_id', 'f1111111-1111-4111-8111-111111111111',
        'portions', 2
      )
    ),
    jsonb_build_array(
      jsonb_build_object(
        'pos_name', 'Hleb kasa',
        'recipe_id', 'f1111111-1111-4111-8111-111111111111',
        'action', 'recipe'
      )
    )
  );

  v_import := (v_result->>'import_id')::uuid;
  v_sale := (v_result->>'sale_id')::uuid;
  perform set_config('test.pos_import_id', v_import::text, true);
  perform set_config('test.pos_sale_id', v_sale::text, true);
  perform set_config('test.pos_sha', v_sha, true);

  select qty into v_qty
  from public.stock_levels
  where venue_id = 'd1111111-1111-4111-8111-111111111111'
    and ingredient_id = 'e1111111-1111-4111-8111-111111111111';
  -- 10 - (0.2 * 2) = 9.6
  if v_qty <> 9.6 then
    raise exception 'server qty mismatch: %', v_qty;
  end if;

  select count(*)::int into v_moves
  from public.stock_moves
  where sale_id = v_sale and type = 'prodaja' and undone = false;
  if v_moves <> 2 then
    raise exception 'expected 2 stock moves, got %', v_moves;
  end if;

  select count(*)::int into v_sales
  from public.recipe_sales
  where import_id = v_import and undone = false;
  if v_sales <> 1 then
    raise exception 'expected 1 recipe_sales row, got %', v_sales;
  end if;

  select count(*)::int into v_map
  from public.pos_item_mappings
  where venue_id = 'd1111111-1111-4111-8111-111111111111';
  if v_map <> 1 then
    raise exception 'expected remembered mapping';
  end if;

  -- duplicate sha rejected
  begin
    perform public.apply_pos_import(
      'd1111111-1111-4111-8111-111111111111',
      (timezone('Europe/Belgrade', now()))::date,
      'dnevni-again.csv',
      v_sha,
      jsonb_build_array(
        jsonb_build_object(
          'pos_name', 'Hleb kasa',
          'recipe_id', 'f1111111-1111-4111-8111-111111111111',
          'portions', 1
        )
      ),
      '[]'::jsonb
    );
    raise exception 'duplicate sha allowed';
  exception
    when others then
      if position('DUPLICATE_IMPORT' in sqlerrm) = 0 then raise; end if;
  end;
end;
$$;

-- Non-member cannot read POS tables
set local "request.jwt.claim.sub" = 'c3333333-3333-4333-8333-333333333333';
set local "request.jwt.claims" = '{"sub":"c3333333-3333-4333-8333-333333333333","role":"authenticated"}';

do $$
declare
  v_count int;
begin
  select count(*)::int into v_count from public.pos_item_mappings;
  if v_count <> 0 then
    raise exception 'non-member read pos_item_mappings';
  end if;
  select count(*)::int into v_count from public.pos_imports;
  if v_count <> 0 then
    raise exception 'non-member read pos_imports';
  end if;
  select count(*)::int into v_count from public.recipe_sales;
  if v_count <> 0 then
    raise exception 'non-member read recipe_sales';
  end if;
end;
$$;

-- Undo restores levels; re-import same sha still blocked
set local "request.jwt.claim.sub" = 'c1111111-1111-4111-8111-111111111111';
set local "request.jwt.claims" = '{"sub":"c1111111-1111-4111-8111-111111111111","role":"authenticated"}';

do $$
declare
  v_import uuid := current_setting('test.pos_import_id')::uuid;
  v_sha text := current_setting('test.pos_sha');
  v_qty numeric;
  v_status text;
  v_undone_moves int;
begin
  perform public.undo_pos_import(v_import);

  select status into v_status from public.pos_imports where id = v_import;
  if v_status <> 'undone' then
    raise exception 'import not marked undone';
  end if;

  select qty into v_qty
  from public.stock_levels
  where venue_id = 'd1111111-1111-4111-8111-111111111111'
    and ingredient_id = 'e1111111-1111-4111-8111-111111111111';
  if v_qty <> 10 then
    raise exception 'undo did not restore qty: %', v_qty;
  end if;

  select count(*)::int into v_undone_moves
  from public.stock_moves
  where sale_id = current_setting('test.pos_sale_id')::uuid
    and undone = true;
  if v_undone_moves <> 2 then
    raise exception 'moves not flagged undone';
  end if;

  begin
    perform public.apply_pos_import(
      'd1111111-1111-4111-8111-111111111111',
      (timezone('Europe/Belgrade', now()))::date,
      'dnevni-retry.csv',
      v_sha,
      jsonb_build_array(
        jsonb_build_object(
          'pos_name', 'Hleb kasa',
          'recipe_id', 'f1111111-1111-4111-8111-111111111111',
          'portions', 1
        )
      ),
      '[]'::jsonb
    );
    raise exception 'sha allowed after undo';
  exception
    when others then
      if position('DUPLICATE_IMPORT' in sqlerrm) = 0 then raise; end if;
  end;
end;
$$;

select 'ok';
rollback;
