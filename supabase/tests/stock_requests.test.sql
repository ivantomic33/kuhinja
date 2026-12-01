-- Redesign PR 4 (§6.2, §6.3, §16): cook requests and the cook waste path.
-- A cook inserts only through create_stock_request, reads only own rows,
-- cannot update/delete (D2); chef sees and decides all rows. Cook waste
-- goes through cook_add_waste_entry with no money in the result.
-- Run against a local migrated database (ROLLBACK at the end).
begin;
select '1..1';

insert into auth.users (id, email, aud, role)
values ('d0000000-0000-4000-8000-000000000001', 'sr-owner@example.test', 'authenticated', 'authenticated'),
       ('d0000000-0000-4000-8000-000000000002', 'sr-cook@example.test', 'authenticated', 'authenticated'),
       ('d0000000-0000-4000-8000-000000000003', 'sr-chef@example.test', 'authenticated', 'authenticated'),
       ('d0000000-0000-4000-8000-000000000004', 'sr-cook2@example.test', 'authenticated', 'authenticated'),
       ('d0000000-0000-4000-8000-000000000005', 'sr-other@example.test', 'authenticated', 'authenticated');

insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status)
values ('d0000000-0000-4000-8000-000000000001', 'sr_customer', 'sr_subscription', 'sr_price', 'pro', 'active');

insert into public.venues (id, owner_id, name)
values ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Lokal SR'),
       ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000005', 'Tudji lokal');

insert into public.workspace_members (workspace_id, user_id, role)
select v.workspace_id, m.user_id, m.role
from public.venues v
cross join (values ('d0000000-0000-4000-8000-000000000002'::uuid, 'cook'),
                   ('d0000000-0000-4000-8000-000000000003'::uuid, 'chef'),
                   ('d0000000-0000-4000-8000-000000000004'::uuid, 'cook')) as m(user_id, role)
where v.id = 'd1000000-0000-4000-8000-000000000001';

insert into public.ingredients (id, venue_id, name, unit, price)
values ('d2000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Mleko', 'l', 123.45),
       ('d2000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000002', 'Tudje', 'kg', 9);

insert into public.stock_levels (venue_id, ingredient_id, qty, min_qty)
values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 5, 2);

do $$
declare
  v_venue constant uuid := 'd1000000-0000-4000-8000-000000000001';
  v_other_venue constant uuid := 'd1000000-0000-4000-8000-000000000002';
  v_ing constant uuid := 'd2000000-0000-4000-8000-000000000001';
  v_other_ing constant uuid := 'd2000000-0000-4000-8000-000000000002';
  v_ws uuid := (select workspace_id from public.venues where id = 'd1000000-0000-4000-8000-000000000001');
  v_id uuid;
  v_id2 uuid;
  v_n integer;
  v_json text;
  v_failed boolean;
begin
  -- ---------------- cook ----------------
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
  set local role authenticated;

  v_id := public.create_stock_request(v_venue, v_ing, 2.5, 'sutra_ujutru', '  za vikend  ');
  if (select unit from public.stock_requests where id = v_id) <> 'l' then raise exception 'unit not copied'; end if;
  if (select reason from public.stock_requests where id = v_id) <> 'za vikend' then raise exception 'reason not trimmed'; end if;

  -- Direct insert is rejected (ingredients exists() runs as the cook).
  v_failed := false;
  begin
    insert into public.stock_requests (workspace_id, venue_id, ingredient_id, qty, unit, needed_by)
    values (v_ws, v_venue, v_ing, 1, 'l', 'za_vikend');
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'cook direct insert allowed'; end if;

  -- D2: no update / delete for cooks (RLS filters the row: 0 rows affected).
  update public.stock_requests set qty = 99 where id = v_id;
  delete from public.stock_requests where id = v_id;
  reset role;
  if (select qty from public.stock_requests where id = v_id) <> 2.5 then raise exception 'cook changed request'; end if;
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
  set local role authenticated;

  -- Validation and foreign objects.
  foreach v_json in array array['qty', 'needed', 'foreign_ing', 'foreign_venue'] loop
    v_failed := false;
    begin
      case v_json
        when 'qty' then perform public.create_stock_request(v_venue, v_ing, 0, 'sutra_ujutru', null);
        when 'needed' then perform public.create_stock_request(v_venue, v_ing, 1, 'odmah', null);
        when 'foreign_ing' then perform public.create_stock_request(v_venue, v_other_ing, 1, 'sutra_ujutru', null);
        else perform public.create_stock_request(v_other_venue, v_other_ing, 1, 'sutra_ujutru', null);
      end case;
    exception when others then v_failed := true;
    end;
    if not v_failed then raise exception 'create_stock_request accepted %', v_json; end if;
  end loop;

  -- Pending cap: 30 per user per venue.
  for v_n in 2..30 loop
    perform public.create_stock_request(v_venue, v_ing, 1, 'za_vikend', null);
  end loop;
  v_failed := false;
  begin
    perform public.create_stock_request(v_venue, v_ing, 1, 'za_vikend', null);
  exception when others then
    v_failed := sqlerrm = 'TOO_MANY_PENDING';
  end;
  if not v_failed then raise exception 'pending cap not enforced'; end if;

  select count(*) into v_n from public.cook_my_requests(v_venue);
  if v_n <> 20 then raise exception 'cook_my_requests limit: %', v_n; end if;
  select row_to_json(r)::text into v_json from public.cook_my_requests(v_venue) r limit 1;
  if v_json ~* '(price|cost|123\.45)' then raise exception 'cook_my_requests leaks money: %', v_json; end if;

  -- cook_shortages includes a summed pending-request row, no requester.
  if (select qty from public.cook_shortages(v_venue) where status = 'zahtev') is distinct from 31.5 then
    raise exception 'cook_shortages zahtev qty wrong';
  end if;
  select json_agg(s)::text into v_json from public.cook_shortages(v_venue) s;
  if v_json ~* '(requested_by|d0000000)' then raise exception 'cook_shortages leaks requester'; end if;

  -- Cook waste path (fix for PR 2): works, no money back.
  select row_to_json(w)::text into v_json
  from public.cook_add_waste_entry(v_ing, null, 1.5, null, 'pokvareno', null, null) w;
  if v_json is null or v_json ~* '(cost|price|123\.45)' then raise exception 'cook waste result: %', v_json; end if;
  v_failed := false;
  begin
    perform public.cook_add_waste_entry(v_other_ing, null, 1, null, 'pokvareno', null, null);
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'cook waste on foreign ingredient allowed'; end if;
  -- Old invoker path still fails for cooks (kept for chef+).
  v_failed := false;
  begin
    perform public.add_waste_entry(v_ing, null, 1, null, 'pokvareno');
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'add_waste_entry unexpectedly works for cook'; end if;

  -- ---------------- second cook sees only own rows ----------------
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
  if (select count(*) from public.stock_requests) <> 0 then raise exception 'cook sees other cook rows'; end if;
  if (select count(*) from public.cook_my_requests(v_venue)) <> 0 then raise exception 'cook_my_requests shows others'; end if;
  v_id2 := public.create_stock_request(v_venue, v_ing, 1, 'danas_do_15', null);

  -- ---------------- outsider ----------------
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000005', true);
  v_failed := false;
  begin
    perform public.cook_my_requests(v_venue);
  exception when sqlstate '42501' then v_failed := true;
  end;
  if not v_failed then raise exception 'outsider reads cook_my_requests'; end if;
  if (select count(*) from public.stock_requests where venue_id = v_venue) <> 0 then raise exception 'outsider sees requests'; end if;

  -- ---------------- chef ----------------
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000003', true);
  if (select count(*) from public.stock_requests where venue_id = v_venue) <> 31 then raise exception 'chef row count'; end if;
  update public.stock_requests set status = 'odbijeno', decided_by = auth.uid(), decided_at = now() where id = v_id2;
  if (select status from public.stock_requests where id = v_id2) <> 'odbijeno' then raise exception 'chef cannot decide'; end if;
  -- Chef manual row ("Dodaj stavku").
  perform public.create_stock_request(v_venue, v_ing, 3, 'za_vikend', null);
  reset role;

  if exists (select 1 from information_schema.role_table_grants
             where table_name = 'stock_requests' and grantee = 'anon') then
    raise exception 'anon has grants on stock_requests';
  end if;
end $$;

select 'stock_requests ok' as result;
rollback;
