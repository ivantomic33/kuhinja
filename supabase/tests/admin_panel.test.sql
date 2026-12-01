-- Admin panel RLS / definer tests (owner, support, reader, non-admin).
-- Transactional: begin ... rollback. Requires migrations 20261227120000..120300.
begin;
select '1..1';

insert into auth.users (id, email, aud, role, email_confirmed_at, last_sign_in_at) values
  ('ad000000-0000-4000-8000-000000000001', 'own@example.test', 'authenticated', 'authenticated', now(), now()),
  ('ad000000-0000-4000-8000-000000000002', 'sup@example.test', 'authenticated', 'authenticated', now(), now()),
  ('ad000000-0000-4000-8000-000000000003', 'rea@example.test', 'authenticated', 'authenticated', now(), now()),
  ('ad000000-0000-4000-8000-000000000004', 'user@example.test', 'authenticated', 'authenticated', now(), now() - interval '8 days'),
  ('ad000000-0000-4000-8000-000000000005', 'cook@example.test', 'authenticated', 'authenticated', now(), now() - interval '1 day');

insert into public.app_admins (user_id, role) values
  ('ad000000-0000-4000-8000-000000000001', 'owner'),
  ('ad000000-0000-4000-8000-000000000002', 'support'),
  ('ad000000-0000-4000-8000-000000000003', 'reader');

create or replace function pg_temp.act_as(p_user uuid, p_aal text default 'aal2', p_totp_age integer default 10)
returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal,
    'amr', jsonb_build_array(jsonb_build_object('method', 'totp',
      'timestamp', extract(epoch from now())::bigint - p_totp_age))
  )::text, true);
end
$f$;

create or replace function pg_temp.expect_error(p_sql text, p_contains text)
returns void language plpgsql as $f$
begin
  execute p_sql;
  raise exception 'expected failure (%): %', p_contains, p_sql;
exception when others then
  if sqlerrm like 'expected failure%' then raise; end if;
  if position(p_contains in sqlerrm) = 0 then
    raise exception 'wrong error for %: % (wanted %)', p_sql, sqlerrm, p_contains;
  end if;
end
$f$;

grant execute on function pg_temp.act_as(uuid, text, integer) to authenticated;
grant execute on function pg_temp.expect_error(text, text) to authenticated;

do $$
declare
  v_owner constant uuid := 'ad000000-0000-4000-8000-000000000001';
  v_support constant uuid := 'ad000000-0000-4000-8000-000000000002';
  v_reader constant uuid := 'ad000000-0000-4000-8000-000000000003';
  v_user constant uuid := 'ad000000-0000-4000-8000-000000000004';
  v_cook constant uuid := 'ad000000-0000-4000-8000-000000000005';
  v_ws uuid;
  v_json jsonb;
  v_ids uuid[];
  v_count integer;
  v_def text;
begin
  -- The cook joins the customer's workspace (two venues in it).
  select workspace_id into v_ws from public.workspace_members where user_id = v_user and role = 'owner' limit 1;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, v_cook, 'cook')
  on conflict do nothing;
  insert into public.venues (owner_id, name) values (v_user, 'Drugi lokal');

  -- ---------------- non-admin ----------------
  perform pg_temp.act_as(v_user);
  set local role authenticated;
  assert (select count(*) from public.app_admins) = 0, 'non-admin sees no app_admins';
  assert (select count(*) from public.admin_audit_log) = 0, 'non-admin sees no audit';
  assert (select count(*) from public.app_settings) = 0, 'non-admin cannot read settings table';
  assert (select count(*) from public.admin_notes) = 0, 'non-admin sees no notes';
  assert (select count(*) from public.manual_entitlements) = 0, 'non-admin sees no manual grants';
  perform pg_temp.expect_error('select public.admin_overview()', 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error($q$select public.admin_set_access('signup', false, 'x', null)$q$, 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error($q$update public.app_settings set signup_enabled = false$q$, 'permission denied');
  perform pg_temp.expect_error($q$insert into public.manual_entitlements (user_id, plan, reason) values (auth.uid(), 'pro', 'x')$q$, 'permission denied');
  perform pg_temp.expect_error($q$insert into public.app_admins (user_id, role) values (auth.uid(), 'owner')$q$, 'permission denied');
  perform pg_temp.expect_error($q$select public.admin_audit_system('x', 'x', 'x')$q$, 'permission denied');
  perform pg_temp.expect_error($q$select public.admin_audit_write('x', 'x', 'x')$q$, 'permission denied');
  assert (public.app_public_settings() ->> 'signup_enabled')::boolean, 'public settings readable';
  v_json := public.app_request_gate('free');
  assert not (v_json ->> 'is_admin')::boolean, 'gate: not admin';
  reset role;

  -- ---------------- reader ----------------
  perform pg_temp.act_as(v_reader);
  set local role authenticated;
  v_json := public.admin_overview();
  assert v_json -> 'recent_actions' = 'null'::jsonb, 'reader gets no recent actions';
  assert v_json -> 'last_changes' = 'null'::jsonb, 'reader gets no last changes (names)';
  assert v_json #> '{attention,manual_expired_example}' = 'null'::jsonb, 'reader gets no example venue';
  assert v_json::text not like '%@example.test%', 'reader overview has no emails';
  v_json := public.admin_paketi();
  assert v_json -> 'failed' = 'null'::jsonb and v_json -> 'expiring' = 'null'::jsonb, 'reader paketi has no venue lists';
  assert (select count(*) from public.admin_audit_log) = 0, 'reader cannot select audit';
  perform pg_temp.expect_error('select public.admin_list_accounts()', 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error('select public.admin_list_audit()', 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error(format('select public.admin_add_note(%L, %L)', v_user, 'x'), 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error(format('select public.admin_grant_manual(%L, %L, null, %L)', v_user, 'pro', 'x'), 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error(format($q$update public.app_admins set role = 'owner' where user_id = %L$q$, v_reader), 'permission denied');
  reset role;

  -- reader without aal2 cannot even read aggregates
  perform pg_temp.act_as(v_reader, 'aal1');
  set local role authenticated;
  perform pg_temp.expect_error('select public.admin_overview()', 'ADMIN_MFA_REQUIRED');
  assert (select count(*) from public.app_admins) = 0, 'aal1 sees no app_admins';
  reset role;

  -- ---------------- support ----------------
  perform pg_temp.act_as(v_support);
  set local role authenticated;
  v_json := public.admin_list_accounts(null, null, null, null, 25, 0);
  assert (v_json ->> 'total')::int >= 5, 'support lists accounts';
  assert jsonb_array_length(public.admin_list_accounts(null, null, null, null, 2, 0) -> 'rows') = 2, 'page size respected';
  assert (public.admin_list_accounts('user@example', null, null, null, 25, 0) ->> 'total')::int = 1, 'search by email';
  assert (public.admin_list_accounts('100%_', null, null, null, 25, 0) ->> 'total')::int = 0, 'wildcards are escaped';
  assert (public.admin_list_accounts(null, 'free', null, 'active', 25, 0) ->> 'total')::int >= 1, 'filtered list';
  v_json := public.admin_account_detail(v_user);
  assert v_json ->> 'email' = 'user@example.test', 'support sees detail';
  perform public.admin_add_note(v_user, 'Pitao za uvoz.');
  perform public.admin_grant_manual(v_user, 'business', now() + interval '30 days', 'Pilot dogovor');
  reset role;
  assert (select plan from public.billing_entitlement_row(v_user)) = 'business', 'manual grant is effective';
  set local role authenticated;
  v_ids := public.admin_suspend_account(v_user, 'Zloupotreba');
  assert v_user = any (v_ids) and v_cook = any (v_ids), 'suspension returns owner and members';
  perform pg_temp.expect_error(format('select public.admin_save_banner(null, %L, %L, now(), now() + interval %L, array[%L], null, true, %L)',
    'Tekst', 'info', '1 day', 'pro', 'x'), 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error(format('select public.admin_set_role(%L, %L, %L)', v_reader, 'owner', 'x'), 'ADMIN_FORBIDDEN');
  perform pg_temp.expect_error($q$select public.admin_set_access('signup', false, 'x', null)$q$, 'ADMIN_FORBIDDEN');
  assert (select count(*) from public.admin_audit_log) >= 3, 'support reads audit';
  perform pg_temp.expect_error('update public.admin_audit_log set reason = reason', 'permission denied');
  perform pg_temp.expect_error('delete from public.admin_audit_log', 'permission denied');
  reset role;

  -- suspended users get no token; members of the suspended workspace too
  assert public.auth_hook_custom_access_token(jsonb_build_object('user_id', v_cook, 'claims', '{}'::jsonb,
    'authentication_method', 'token_refresh')) ? 'error', 'suspended member refresh rejected';
  perform pg_temp.act_as(v_support);
  set local role authenticated;
  v_ids := public.admin_lift_suspension(v_user, 'Rešeno');
  assert v_cook = any (v_ids), 'lift returns members to unban';
  reset role;

  -- support step-up: stale TOTP blocks suspension
  perform pg_temp.act_as(v_support, 'aal2', 600);
  set local role authenticated;
  perform pg_temp.expect_error(format('select public.admin_suspend_account(%L, %L)', v_user, 'x'), 'ADMIN_STEP_UP_REQUIRED');
  reset role;

  -- ---------------- owner ----------------
  perform pg_temp.act_as(v_owner);
  set local role authenticated;
  perform public.admin_set_access('signup', false, 'Talas lažnih registracija', null);
  assert not (public.app_public_settings() ->> 'signup_enabled')::boolean, 'signup off';
  perform pg_temp.expect_error($q$select public.auth_hook_before_user_created('{}'::jsonb)$q$, 'permission denied');
  reset role;
  assert public.auth_hook_before_user_created(jsonb_build_object('user', jsonb_build_object('email', 'new@example.test'))) ? 'error',
    'hook rejects signup when off';
  set local role authenticated;
  perform public.admin_set_access('signup', true, 'Gotovo', null);
  perform public.admin_set_access('confirmation', false, 'Mail kasni', 24);
  perform pg_temp.expect_error($q$select public.admin_set_access('confirmation', false, 'x', 168)$q$, 'ADMIN_INVALID_DURATION');
  perform pg_temp.expect_error(format('select public.admin_set_role(%L, %L, %L)', v_owner, 'reader', 'x'), 'ADMIN_SELF_ROLE_CHANGE');
  perform pg_temp.expect_error(format('select public.admin_remove(%L, %L)', v_owner, 'x'), 'ADMIN_SELF_ROLE_CHANGE');
  perform public.admin_set_role(v_support, 'reader', 'Promena posla');
  perform public.admin_set_role(v_support, 'support', 'Vraćeno');
  v_json := public.admin_list_admins();
  assert jsonb_array_length(v_json -> 'admins') = 3, 'owner lists admins';
  perform public.admin_save_banner(null, 'Novo: uvoz iz kase.', 'novo', now() - interval '1 minute', now() + interval '1 day',
    array['pro', 'business'], '/uvoz', true, 'Najava');
  perform pg_temp.expect_error(format('select public.admin_save_banner(null, %L, %L, now(), now() + interval %L, array[%L], %L, true, %L)',
    'x', 'info', '1 day', 'pro', 'https://evil.example', 'x'), 'admin_banners_link_url_check');
  -- step-up for dangerous owner switch
  perform pg_temp.act_as(v_owner, 'aal2', 900);
  perform pg_temp.expect_error($q$select public.admin_set_access('login', false, 'x', null)$q$, 'ADMIN_STEP_UP_REQUIRED');
  perform public.admin_set_access('login', true, 'Turning on needs no step-up', null);
  reset role;

  -- banners reach kitchen users on the targeted plan
  perform pg_temp.act_as(v_user, 'aal1');
  set local role authenticated;
  assert jsonb_array_length(public.app_request_gate('business') -> 'banners') = 1, 'banner for business';
  assert jsonb_array_length(public.app_request_gate('free') -> 'banners') = 0, 'no banner for free';
  reset role;

  -- last owner cannot be demoted, even by the database owner role in SQL
  begin
    delete from public.app_admins where user_id = v_owner;
    raise exception 'last owner removed';
  exception when others then
    if sqlerrm = 'last owner removed' then raise; end if;
    assert sqlerrm like '%ADMIN_LAST_OWNER%', 'last owner guard: ' || sqlerrm;
  end;

  -- audit log immutable even for the service role
  set local role service_role;
  perform pg_temp.expect_error('update public.admin_audit_log set reason = reason', 'permission denied');
  perform pg_temp.expect_error('delete from public.admin_audit_log', 'permission denied');
  reset role;
  begin
    update public.admin_audit_log set reason = 'x';
    raise exception 'audit update succeeded';
  exception when others then
    if sqlerrm = 'audit update succeeded' then raise; end if;
  end;

  -- confirmation expiry repairs itself on read
  update public.app_settings set email_confirmation_resume_at = now() - interval '1 second' where id;
  assert (public.app_public_settings() ->> 'email_confirmation_required')::boolean, 'confirmation auto-on after expiry';
  select count(*) into v_count from public.admin_audit_log where action = 'settings.confirmation_auto_on';
  assert v_count = 1, 'auto-on audited once';

  -- active venues: cook signed in 1 day ago -> both venues of the workspace count;
  -- owner signed in 8 days ago does not count on its own.
  select count(*) into v_count from public.venues v
  where v.workspace_id = v_ws;
  assert public.admin_active_venue_count(now() - interval '7 days') >= v_count, 'workspace venues active via member';
  update auth.users set last_sign_in_at = now() - interval '8 days' where id = v_cook;
  assert public.admin_active_venue_count(now() - interval '7 days') =
    (select count(*) from public.venues v where exists (select 1 from auth.users u
      where u.last_sign_in_at >= now() - interval '7 days' and (v.owner_id = u.id or exists (
        select 1 from public.workspace_members wm where wm.workspace_id = v.workspace_id and wm.user_id = u.id)))),
    'active venue count matches definition';
  assert not exists (select 1 from public.venues v where v.workspace_id = v_ws
    and v.id in (select v2.id from public.venues v2 where false)), 'sanity';

  -- Paddle path never touches manual grants (binding §5.3/§8).
  assert position('manual_entitlements' in pg_get_functiondef(
    'public.apply_paddle_subscription(text, timestamptz, text, jsonb, text)'::regprocedure)) = 0,
    'apply_paddle_subscription does not reference manual_entitlements';
  assert not has_table_privilege('service_role', 'public.manual_entitlements', 'insert,update,delete,truncate'),
    'service_role cannot write manual grants';
  assert not has_table_privilege('service_role', 'public.app_settings', 'insert,update,delete'),
    'service_role cannot write app_settings';
  assert not has_table_privilege('anon', 'public.app_admins', 'select'), 'anon has nothing on app_admins';

  -- ---------------------------------------------------------------
  -- Security review fixes
  -- ---------------------------------------------------------------
  -- L1: an invite can only be accepted by a CONFIRMED address.
  reset role;
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    ('ad000000-0000-4000-8000-0000000000a1', 'unconf@example.test', 'authenticated', 'authenticated', null),
    ('ad000000-0000-4000-8000-0000000000a2', 'conf@example.test', 'authenticated', 'authenticated', now()),
    ('ad000000-0000-4000-8000-0000000000a3', 'owner2@example.test', 'authenticated', 'authenticated', now());
  insert into public.admin_invites (email, role, token_hash, expires_at, invited_by) values
    ('unconf@example.test', 'support', repeat('a', 64), now() + interval '7 days', v_owner),
    ('conf@example.test', 'reader', repeat('b', 64), now() + interval '7 days', v_owner);
  set local role authenticated;
  perform pg_temp.act_as('ad000000-0000-4000-8000-0000000000a1', 'aal1', 9999);
  perform pg_temp.expect_error(format('select public.admin_accept_invite(%L)', repeat('a', 64)), 'ADMIN_INVITE_INVALID');
  perform pg_temp.act_as('ad000000-0000-4000-8000-0000000000a2', 'aal1', 9999);
  assert public.admin_accept_invite(repeat('b', 64)) = 'reader', 'confirmed address accepts';
  reset role;
  assert not exists (select 1 from public.app_admins where user_id = 'ad000000-0000-4000-8000-0000000000a1'),
    'unconfirmed address did not become admin';

  -- L2: removing / demoting an owner revokes their pending invites.
  insert into public.app_admins (user_id, role) values ('ad000000-0000-4000-8000-0000000000a3', 'owner');
  insert into public.admin_invites (email, role, token_hash, expires_at, invited_by) values
    ('p1@example.test', 'support', repeat('c', 64), now() + interval '7 days', 'ad000000-0000-4000-8000-0000000000a3'),
    ('p2@example.test', 'reader', repeat('d', 64), now() + interval '7 days', 'ad000000-0000-4000-8000-0000000000a3');
  set local role authenticated;
  perform pg_temp.act_as(v_owner);
  perform public.admin_set_role('ad000000-0000-4000-8000-0000000000a3', 'support', 'Više nije vlasnik');
  reset role;
  assert (select count(*) from public.admin_invites
          where invited_by = 'ad000000-0000-4000-8000-0000000000a3' and revoked_at is null) = 0,
    'demotion revoked the pending invites';
  assert (select (metadata ->> 'revoked_invites')::int from public.admin_audit_log
          where action = 'admin.role' order by id desc limit 1) = 2, 'audit records revoked invites';
  insert into public.admin_invites (email, role, token_hash, expires_at, invited_by) values
    ('p3@example.test', 'support', repeat('e', 64), now() + interval '7 days', 'ad000000-0000-4000-8000-0000000000a3');
  set local role authenticated;
  perform pg_temp.act_as(v_owner);
  perform public.admin_remove('ad000000-0000-4000-8000-0000000000a3', 'Odlazak iz firme');
  reset role;
  assert not exists (select 1 from public.admin_invites
          where invited_by = 'ad000000-0000-4000-8000-0000000000a3' and revoked_at is null),
    'removal revoked the pending invites';
  assert exists (select 1 from public.admin_invites
          where token_hash = repeat('b', 64) and accepted_at is not null), 'accepted invites untouched';

  -- M4: an internal error in the access-token hook fails open (claims returned).
  v_def := pg_get_functiondef('public.is_user_suspended(uuid)'::regprocedure);
  create or replace function public.is_user_suspended(p_user_id uuid) returns boolean
    language plpgsql stable security definer set search_path = '' as $boom$
    begin raise exception 'simulated helper failure'; end $boom$;
  v_json := public.auth_hook_custom_access_token(jsonb_build_object(
    'user_id', v_user, 'authentication_method', 'password', 'claims', jsonb_build_object('sub', v_user)));
  assert v_json ? 'claims' and not v_json ? 'error', 'hook fails open on internal error';
  assert v_json -> 'claims' ->> 'sub' = v_user::text, 'original claims returned';
  execute v_def;
  -- ...but a real suspension still blocks.
  insert into public.account_suspensions (user_id, reason) values (v_user, 'Test M4');
  assert public.auth_hook_custom_access_token(jsonb_build_object(
    'user_id', v_user, 'authentication_method', 'token_refresh', 'claims', '{}'::jsonb)) ? 'error',
    'suspended user still blocked after the M4 wrapper';
  delete from public.account_suspensions where user_id = v_user and reason = 'Test M4';

  -- L4: service_role has no EXECUTE on internals / admin RPCs and no TRUNCATE on admin tables.
  assert not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('service_role', p.oid, 'execute')
      and (p.proname like 'admin\_%' or p.proname in ('is_user_suspended', 'app_settings_repair',
        'app_admin_rank', 'app_admin_role', 'is_app_admin', 'is_app_admin_role', 'app_request_gate',
        'active_manual_entitlement', 'auth_hook_before_user_created', 'auth_hook_custom_access_token'))),
    'service_role has no execute on admin internals';
  assert has_function_privilege('service_role', 'public.app_public_settings()', 'execute'),
    'service_role keeps app_public_settings';
  assert has_function_privilege('supabase_auth_admin', 'public.auth_hook_custom_access_token(jsonb)', 'execute'),
    'auth admin keeps the hook';
  assert not exists (
    select 1 from unnest(array['app_admins', 'admin_invites', 'admin_audit_log', 'app_settings', 'admin_notes',
      'account_suspensions', 'admin_banners', 'admin_banner_dismissals', 'manual_entitlements']) t
    where has_table_privilege('service_role', ('public.' || t)::regclass, 'truncate')),
    'service_role has no truncate on admin tables';
  assert has_function_privilege('authenticated', 'public.admin_me()', 'execute'), 'app RPCs still callable';

  -- crafted search_path cannot redirect the role helpers
  perform set_config('search_path', 'pg_temp, public', true);
  perform pg_temp.act_as(v_reader);
  assert not public.is_app_admin_role('owner'), 'search_path does not change role resolution';
  assert (select proconfig from pg_proc where oid = 'public.is_app_admin_role(text)'::regprocedure) @> array['search_path=""'],
    'is_app_admin_role has fixed search_path';
end $$;

rollback;
