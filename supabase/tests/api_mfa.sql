-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/api_mfa.sql
-- All fixtures and mutations are rolled back.
begin;

do $test$
declare
  v_user uuid := gen_random_uuid();
  v_workspace uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@api-audit.invalid', '{}'::jsonb, '{}'::jsonb, now(), now());
  select workspace_id into strict v_workspace from public.workspace_members
    where user_id = v_user and role = 'owner';
  insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values (gen_random_uuid(), v_user, 'totp', 'verified', 'audit-fixture', now(), now());
  insert into public.floor_tables (workspace_id, name, shape, seats, x, y)
  values (v_workspace, 'MFA test', 'round', 2, 10, 10);
  perform set_config('test.api_user', v_user::text, true);
  perform set_config('test.api_workspace', v_workspace::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end
$test$;

set local role authenticated;
do $test$
declare
  v_workspace uuid := current_setting('test.api_workspace')::uuid;
begin
  if public.is_member(v_workspace, 'cook') then
    raise exception 'MFA bypass: is_member granted aal1';
  end if;
  if exists (select from public.floor_tables where workspace_id = v_workspace) then
    raise exception 'MFA bypass: new floor table RLS granted aal1';
  end if;
  begin
    perform public.cook_recipes(v_workspace);
    raise exception 'MFA bypass: cook_recipes granted aal1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_workspace('must not be created');
    raise exception 'MFA bypass: create_workspace granted aal1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.schedule_load(null, null);
    raise exception 'MFA bypass: schedule_load granted aal1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_entitlements(current_setting('test.api_user')::uuid);
    raise exception 'MFA bypass: get_entitlements granted aal1';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.api_user'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if not public.is_member(v_workspace, 'cook') then
    raise exception 'MFA regression: aal2 member lost access';
  end if;
  if not exists (select from public.floor_tables where workspace_id = v_workspace) then
    raise exception 'MFA regression: aal2 cannot read own floor tables';
  end if;
  perform public.cook_recipes(v_workspace);
  perform public.get_entitlements(current_setting('test.api_user')::uuid);
end
$test$;
reset role;

-- Users without an enrolled factor continue to work at aal1.
delete from auth.mfa_factors where user_id = current_setting('test.api_user')::uuid;
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.api_user'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
do $test$
begin
  if not public.is_member(current_setting('test.api_workspace')::uuid, 'cook') then
    raise exception 'MFA regression: user without factors lost access';
  end if;
end
$test$;
reset role;
rollback;
