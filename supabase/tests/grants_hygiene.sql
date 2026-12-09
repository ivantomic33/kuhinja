-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/grants_hygiene.sql
-- Update 2.1 group 6: invite columns are server-owned, removing a member deletes
-- their pending invites, exact grants on three tables, login events only via
-- service_role. No fixtures survive this transaction.
begin;

do $test$
declare
  v_owner uuid := gen_random_uuid();
  v_manager uuid := gen_random_uuid();
  v_invitee uuid := gen_random_uuid();
  v_session uuid := gen_random_uuid();
  v_ws uuid;
begin
  -- Invite columns: only these four are client-insertable.
  if not has_column_privilege('authenticated', 'public.workspace_invites', 'token_hash', 'insert')
     or has_column_privilege('authenticated', 'public.workspace_invites', 'expires_at', 'insert')
     or has_column_privilege('authenticated', 'public.workspace_invites', 'accepted_at', 'insert')
     or has_column_privilege('authenticated', 'public.workspace_invites', 'accepted_by', 'insert')
     or has_column_privilege('authenticated', 'public.workspace_invites', 'invited_by', 'insert') then
    raise exception 'workspace_invites insert grant is not column-limited';
  end if;

  -- Exact grants (S18).
  if not has_table_privilege('authenticated', 'public.pilot_access', 'select')
     or has_table_privilege('authenticated', 'public.pilot_access', 'insert, update, delete, truncate, references, trigger')
     or has_table_privilege('anon', 'public.pilot_access', 'select') then
    raise exception 'pilot_access grants are not select-only';
  end if;
  if not has_table_privilege('authenticated', 'public.recipe_allergens', 'select')
     or has_table_privilege('authenticated', 'public.recipe_allergens', 'insert, update, delete, truncate, references, trigger')
     or has_table_privilege('anon', 'public.recipe_allergens', 'select') then
    raise exception 'recipe_allergens grants are not select-only';
  end if;
  if not has_table_privilege('authenticated', 'public.stock_requests', 'select')
     or not has_table_privilege('authenticated', 'public.stock_requests', 'insert')
     or not has_table_privilege('authenticated', 'public.stock_requests', 'update')
     or not has_table_privilege('authenticated', 'public.stock_requests', 'delete')
     or has_table_privilege('authenticated', 'public.stock_requests', 'truncate, references, trigger') then
    raise exception 'stock_requests grants are not exactly select/insert/update/delete';
  end if;

  -- Login events (S19).
  if has_function_privilege('authenticated', 'public.login_event_record(text, text)', 'execute')
     or has_function_privilege('anon', 'public.login_event_record(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.login_event_record_for(uuid, uuid, text, text)', 'execute')
     or has_function_privilege('anon', 'public.login_event_record_for(uuid, uuid, text, text)', 'execute')
     or not has_function_privilege('service_role', 'public.login_event_record_for(uuid, uuid, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.workspace_member_revoke_invites()', 'execute') then
    raise exception 'login event functions have the wrong grants';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) values
    (v_owner, v_owner::text || '@grants.invalid', '{}', '{}', now(), now()),
    (v_manager, v_manager::text || '@grants.invalid', '{}', '{}', now(), now()),
    (v_invitee, v_invitee::text || '@grants.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_ws from public.workspace_members where user_id = v_owner and role = 'owner';
  insert into public.subscriptions (user_id, paddle_customer_id, paddle_subscription_id, price_id, plan_key, status, current_period_end)
  values (v_owner, 'ctm_' || v_owner::text, 'sub_' || v_owner::text, 'pri_grants', 'business', 'active', now() + interval '30 days');
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, v_manager, 'manager');

  -- An invite that is already past its 7 days cannot be accepted.
  insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
  values (v_ws, v_invitee::text || '@grants.invalid', 'cook', repeat('e', 64), now() - interval '1 minute');

  insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (v_session, v_owner, now(), now(), 'aal1');

  perform set_config('test.ws', v_ws::text, true);
  perform set_config('test.manager', v_manager::text, true);
  perform set_config('test.invitee', v_invitee::text, true);
  perform set_config('test.owner', v_owner::text, true);
  perform set_config('test.session', v_session::text, true);
end
$test$;

set local role authenticated;

-- Manager: the server owns expiry, acceptance and inviter.
do $test$
declare
  v_ws uuid := current_setting('test.ws')::uuid;
  v_row public.workspace_invites;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.manager'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  begin
    insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
    values (v_ws, 'late@grants.invalid', 'cook', repeat('a', 64), now() + interval '1 year');
    raise exception 'client-chosen expires_at accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workspace_invites (workspace_id, email, role, token_hash, invited_by)
    values (v_ws, 'spoof@grants.invalid', 'cook', repeat('b', 64), current_setting('test.owner')::uuid);
    raise exception 'client-chosen invited_by accepted';
  exception when insufficient_privilege then null;
  end;

  insert into public.workspace_invites (workspace_id, email, role, token_hash)
  values (v_ws, 'cook@grants.invalid', 'cook', repeat('c', 64))
  returning * into v_row;
  if v_row.invited_by <> current_setting('test.manager')::uuid
     or v_row.accepted_at is not null or v_row.accepted_by is not null
     or abs(extract(epoch from v_row.expires_at - (now() + interval '7 days'))) > 5 then
    raise exception 'invite trigger did not force server values: %', row_to_json(v_row);
  end if;
end
$test$;

-- Invitee: an expired invite is rejected.
do $test$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.invitee'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  begin
    perform public.accept_workspace_invite(repeat('e', 64));
    raise exception 'expired invite accepted';
  exception when others then
    if sqlerrm <> 'INVITE_INVALID' then raise; end if;
  end;
end
$test$;

-- The old client-callable login RPC is gone for authenticated.
do $test$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.owner'), 'role', 'authenticated', 'aal', 'aal1', 'session_id', current_setting('test.session'))::text, true);
  begin
    perform public.login_event_record('198.51.100.1', 'forged');
    raise exception 'authenticated may still call login_event_record';
  exception when insufficient_privilege then null;
  end;
end
$test$;

reset role;

-- service_role records the login with the server-supplied IP.
set local role service_role;
select public.login_event_record_for(current_setting('test.owner')::uuid, current_setting('test.session')::uuid, '203.0.113.9', 'UA');
-- A session of another user is ignored.
select public.login_event_record_for(current_setting('test.manager')::uuid, current_setting('test.session')::uuid, '203.0.113.10', 'UA');
reset role;

do $test$
begin
  if not exists (
    select 1 from public.login_events e
    where e.session_id = current_setting('test.session')::uuid
      and e.user_id = current_setting('test.owner')::uuid
      and host(e.ip) = '203.0.113.9'
  ) then
    raise exception 'login_event_record_for did not record the session';
  end if;
  if exists (select 1 from public.login_events e where e.user_id = current_setting('test.manager')::uuid) then
    raise exception 'login_event_record_for accepted a foreign session';
  end if;

  -- Removing the manager deletes the invites they sent that are still pending.
  delete from public.workspace_members
  where workspace_id = current_setting('test.ws')::uuid and user_id = current_setting('test.manager')::uuid;
  if exists (select 1 from public.workspace_invites where token_hash = repeat('c', 64)) then
    raise exception 'removed member''s pending invite survived';
  end if;
  if not exists (select 1 from public.workspace_invites where token_hash = repeat('e', 64)) then
    raise exception 'invites without an inviter must not be touched';
  end if;
end
$test$;

rollback;
