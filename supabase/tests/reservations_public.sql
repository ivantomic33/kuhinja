-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/reservations_public.sql
-- Update 2.1 group 3: venues hidden until opt-in, double opt-in with 15-minute
-- lazy expiry, per-email cap. No fixtures survive this transaction.
begin;

do $test$
declare
  v_user uuid := gen_random_uuid();
  v_workspace uuid;
  v_table uuid;
begin
  if has_function_privilege('anon', 'public.set_reservations_public(uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.create_table_reservation(uuid, text, text, text, timestamptz, integer, text)', 'execute')
     or has_function_privilege('authenticated', 'public.create_table_reservation(uuid, text, text, text, timestamptz, integer, text)', 'execute')
     or has_function_privilege('anon', 'public.confirm_table_reservation(text)', 'execute')
     or has_function_privilege('authenticated', 'public.confirm_table_reservation(text)', 'execute') then
    raise exception 'reservation write RPCs must stay service_role only';
  end if;
  -- The flag changes only through set_reservations_public (no REST UPDATE path).
  if has_column_privilege('authenticated', 'public.workspaces', 'reservations_public', 'update')
     or has_column_privilege('anon', 'public.workspaces', 'reservations_public', 'update') then
    raise exception 'workspaces.reservations_public must not be directly updatable';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@res-test.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_workspace from public.workspace_members where user_id = v_user and role = 'owner';
  insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end)
  values (v_user, 'ctm_' || v_user::text, 'sub_' || v_user::text, 'pri_res_test', 'pro', 'active', now() + interval '30 days');
  insert into public.floor_tables (workspace_id, name, shape, seats, x, y)
  values (v_workspace, 'T1', 'round', 4, 10, 10) returning id into v_table;

  -- Hidden by default (S4).
  if exists (select 1 from public.public_reservation_venues() v where v.id = v_workspace) then
    raise exception 'venue listed before the owner opted in';
  end if;
  if public.public_reservation_venue(v_workspace, now() + interval '1 day') is not null then
    raise exception 'venue detail readable before the owner opted in';
  end if;
  begin
    perform public.create_table_reservation(v_table, 'a@res-test.invalid', '0601234567', '', now() + interval '1 day', 2, repeat('a', 64));
    raise exception 'reservation accepted for a hidden venue';
  exception when others then
    if sqlerrm <> 'TABLE_NOT_FOUND' then raise; end if;
  end;

  perform set_config('test.res_user', v_user::text, true);
  perform set_config('test.res_workspace', v_workspace::text, true);
  perform set_config('test.res_table', v_table::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end
$test$;

-- The owner opts in through the RPC (no direct UPDATE path).
set local role authenticated;
select public.set_reservations_public(current_setting('test.res_workspace')::uuid, true);
reset role;

do $test$
declare
  v_workspace uuid := current_setting('test.res_workspace')::uuid;
  v_table uuid := current_setting('test.res_table')::uuid;
  v_day1 timestamptz := date_trunc('hour', now()) + interval '1 day';
  v_day2 timestamptz := date_trunc('hour', now()) + interval '2 days';
  v_day3 timestamptz := date_trunc('hour', now()) + interval '3 days';
  v_hash1 text := repeat('1', 64);
  v_hash2 text := repeat('2', 64);
  v_status text;
  v_result jsonb;
begin
  if not exists (select 1 from public.public_reservation_venues() v where v.id = v_workspace) then
    raise exception 'venue missing after opt-in';
  end if;

  -- Unverified row holds the slot and shows as pending.
  perform public.create_table_reservation(v_table, 'a@res-test.invalid', '0601234567', 'prozor', v_day1, 2, v_hash1);
  select status into v_status from public.table_reservations where confirm_token_hash = v_hash1;
  if v_status <> 'unverified' then raise exception 'new reservation should be unverified, got %', v_status; end if;
  if (public.public_reservation_venue(v_workspace, v_day1) -> 'tables' -> 0 ->> 'status') <> 'pending' then
    raise exception 'live unverified row should show as pending';
  end if;
  begin
    perform public.create_table_reservation(v_table, 'b@res-test.invalid', '0601234567', '', v_day1, 2, repeat('3', 64));
    raise exception 'overlapping reservation accepted';
  exception when others then
    if sqlerrm <> 'TABLE_TAKEN' then raise; end if;
  end;

  -- Wrong token is refused; right token confirms once.
  begin
    perform public.confirm_table_reservation(repeat('f', 64));
    raise exception 'unknown token confirmed';
  exception when others then
    if sqlerrm <> 'RESERVATION_EXPIRED' then raise; end if;
  end;
  v_result := public.confirm_table_reservation(v_hash1);
  if (v_result ->> 'already')::boolean or v_result ->> 'note' <> 'prozor' then
    raise exception 'first confirm should return the details: %', v_result;
  end if;
  select status into v_status from public.table_reservations where confirm_token_hash = v_hash1;
  if v_status <> 'pending' then raise exception 'confirmed reservation should be pending, got %', v_status; end if;
  if not (public.confirm_table_reservation(v_hash1) ->> 'already')::boolean then
    raise exception 'second confirm must not notify the owner again';
  end if;

  -- 15-minute window: an expired link fails and frees the slot on the next attempt.
  perform public.create_table_reservation(v_table, 'c@res-test.invalid', '0601234567', '', v_day2, 2, v_hash2);
  update public.table_reservations set expires_at = now() - interval '1 second' where confirm_token_hash = v_hash2;
  begin
    perform public.confirm_table_reservation(v_hash2);
    raise exception 'expired link confirmed';
  exception when others then
    if sqlerrm <> 'RESERVATION_EXPIRED' then raise; end if;
  end;
  if (public.public_reservation_venue(v_workspace, v_day2) -> 'tables' -> 0 ->> 'status') <> 'free' then
    raise exception 'expired unverified row still shows as taken';
  end if;
  perform public.create_table_reservation(v_table, 'd@res-test.invalid', '0601234567', '', v_day2, 2, repeat('4', 64));
  if exists (select 1 from public.table_reservations where email = 'c@res-test.invalid' and status <> 'expired') then
    raise exception 'lazy expiry did not mark the old row expired';
  end if;

  -- At most 2 open reservations per email per venue (case-insensitive).
  perform public.create_table_reservation(v_table, 'A@res-test.invalid', '0601234567', '', v_day3, 2, repeat('5', 64));
  begin
    perform public.create_table_reservation(v_table, 'a@res-test.invalid', '0601234567', '', v_day3 + interval '1 day', 2, repeat('6', 64));
    raise exception 'third open reservation for one email accepted';
  exception when others then
    if sqlerrm <> 'TOO_MANY_RESERVATIONS' then raise; end if;
  end;
end
$test$;

-- Opting out hides the venue again.
set local role authenticated;
select public.set_reservations_public(current_setting('test.res_workspace')::uuid, false);
reset role;
do $test$
begin
  if exists (select 1 from public.public_reservation_venues() v where v.id = current_setting('test.res_workspace')::uuid) then
    raise exception 'venue still listed after opt-out';
  end if;
end
$test$;

rollback;
