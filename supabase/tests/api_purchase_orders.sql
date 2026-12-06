-- Run on a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/api_purchase_orders.sql
-- No fixtures or schema changes survive this transaction.
begin;

do $test$
declare
  v_user uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_workspace uuid;
  v_venue uuid;
  v_supplier uuid;
  v_first uuid;
  v_second uuid;
  v_request uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@po-test.invalid', '{}', '{}', now(), now()),
         (v_other, v_other::text || '@po-test.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_workspace from public.workspace_members
  where user_id = v_user and role = 'owner';
  select id into strict v_venue from public.venues where workspace_id = v_workspace;
  insert into public.subscriptions (
    user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end
  ) values (v_user, 'ctm_' || v_user::text, 'sub_' || v_user::text, 'pri_po_test', 'pro', 'active', now() + interval '30 days');
  insert into public.suppliers (workspace_id, name) values (v_workspace, 'PO test') returning id into v_supplier;
  insert into public.ingredients (venue_id, workspace_id, name, unit, price)
  values (v_venue, v_workspace, 'PO first', 'kg', 1) returning id into v_first;
  insert into public.ingredients (venue_id, workspace_id, name, unit, price, supplier_id)
  values (v_venue, v_workspace, 'PO second', 'kg', 1, v_supplier) returning id into v_second;
  insert into public.stock_requests (workspace_id, venue_id, ingredient_id, qty, unit, needed_by, requested_by)
  values (v_workspace, v_venue, v_first, 1, 'kg', 'sutra_ujutru', v_user) returning id into v_request;
  perform set_config('test.po_user', v_user::text, true);
  perform set_config('test.po_other', v_other::text, true);
  perform set_config('test.po_workspace', v_workspace::text, true);
  perform set_config('test.po_first', v_first::text, true);
  perform set_config('test.po_second', v_second::text, true);
  perform set_config('test.po_request', v_request::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end;
$test$;

-- Fail the second supplier's line after the first group was written.
create function pg_temp.fail_po_item() returns trigger language plpgsql as $fn$
begin
  if current_setting('test.po_fail', true) = 'on'
     and new.ingredient_id = current_setting('test.po_second')::uuid then
    raise exception 'forced item failure' using errcode = '23514';
  end if;
  return new;
end;
$fn$;
create trigger api_po_item_failure before insert on public.purchase_order_items
for each row execute function pg_temp.fail_po_item();

set local role authenticated;
do $test$
declare
  v_workspace uuid := current_setting('test.po_workspace')::uuid;
  v_first uuid := current_setting('test.po_first')::uuid;
  v_second uuid := current_setting('test.po_second')::uuid;
  v_request uuid := current_setting('test.po_request')::uuid;
  v_lines jsonb;
  v_orders uuid[];
  v_order uuid;
begin
  v_lines := jsonb_build_array(
    jsonb_build_object('ingredient_id', v_first, 'qty_ordered', 1.2345),
    jsonb_build_object('ingredient_id', v_second, 'qty_ordered', 2)
  );
  perform set_config('test.po_fail', 'on', true);
  begin
    perform public.create_purchase_order_drafts(v_workspace, v_lines, array[v_request], false, true);
    raise exception 'expected the forced second-group failure';
  exception when check_violation then null;
  end;
  if exists (select from public.purchase_orders where workspace_id = v_workspace) then
    raise exception 'partial drafts survived a failed second supplier';
  end if;
  if not exists (select from public.stock_requests where id = v_request and status = 'na_cekanju' and purchase_order_id is null) then
    raise exception 'request changed after a rolled-back draft';
  end if;
  perform set_config('test.po_fail', 'off', true);
  v_orders := public.create_purchase_order_drafts(v_workspace, v_lines, array[v_request], false, true);
  if cardinality(v_orders) <> 2 then raise exception 'missing supplier group'; end if;
  if not exists (select from public.stock_requests where id = v_request and status = 'naruceno' and purchase_order_id = any(v_orders)) then
    raise exception 'request was not linked atomically';
  end if;
  begin
    perform public.create_purchase_order_drafts(v_workspace, v_lines, array[v_request], false, true);
    raise exception 'a stale request was ordered twice';
  exception when raise_exception then
    if sqlerrm <> 'REQUEST_NOT_PENDING' then raise; end if;
  end;
  if (select count(*) from public.purchase_orders where workspace_id = v_workspace) <> 2 then
    raise exception 'stale request created another order';
  end if;
  select purchase_order_id into strict v_order from public.purchase_order_items where ingredient_id = v_first;
  perform set_config('test.po_order', v_order::text, true);
  perform set_config('test.po_fail', 'on', true);
  begin
    perform public.replace_purchase_order_draft_items(v_order, jsonb_build_array(jsonb_build_object(
      'ingredient_id', v_second, 'ingredient_name_snapshot', 'Replacement', 'unit', 'kg', 'qty_ordered', 3
    )));
    raise exception 'expected replacement insert failure';
  exception when check_violation then null;
  end;
  if not exists (select from public.purchase_order_items where purchase_order_id = v_order and ingredient_id = v_first and qty_ordered = 1.2345) then
    raise exception 'failed replacement lost the old items or rounded four decimals';
  end if;
  perform set_config('test.po_fail', 'off', true);
  perform public.mark_purchase_order_sent(v_order, 'test');
  begin
    perform public.replace_purchase_order_draft_items(v_order, '[]');
    raise exception 'sent order accepted replacement';
  exception when sqlstate 'P0001' or sqlstate 'P0002' then
    if sqlerrm not in ('ORDER_NOT_DRAFT', 'ORDER_NOT_FOUND') then raise; end if;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.po_other'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  begin
    perform public.create_purchase_order_drafts(v_workspace, v_lines);
    raise exception 'nonmember created an order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.replace_purchase_order_draft_items(v_order, '[]');
    raise exception 'nonmember replaced another workspace order';
  exception when sqlstate 'P0002' then null;
  end;
end;
$test$;
reset role;
do $test$
begin
  if (select last_number from public.order_counters
      where workspace_id = current_setting('test.po_workspace')::uuid) <> 2 then
    raise exception 'a failed transaction consumed order numbers';
  end if;
end;
$test$;
rollback;
