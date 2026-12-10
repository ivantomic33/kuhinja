-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/mfa_policy_coverage.sql
-- Update 2.1 group 2: fails when any RLS table in public lacks the restrictive
-- mfa_required policy, including tables added by later migrations.
begin;

do $test$
declare
  v_missing text;
  v_user uuid := gen_random_uuid();
  v_workspace uuid;
begin
  select string_agg(c.relname, ', ' order by c.relname) into v_missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and c.relrowsecurity
    and c.relname <> 'legal_consents'
    and not exists (
      select 1 from pg_policy p
      where p.polrelid = c.oid and p.polname = 'mfa_required' and p.polpermissive = false
    );
  if v_missing is not null then
    raise exception 'Tables without mfa_required: % (add select tenant_private.ensure_mfa_required_policies();)', v_missing;
  end if;

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@mfa-coverage.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_workspace from public.workspace_members
    where user_id = v_user and role = 'owner';
  insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values (gen_random_uuid(), v_user, 'totp', 'verified', 'audit-fixture', now(), now());
  insert into public.venue_locations (workspace_id, address, lat, lng)
  values (v_workspace, 'Test 1', 44.8, 20.4);
  perform set_config('test.cov_user', v_user::text, true);
  perform set_config('test.cov_workspace', v_workspace::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end
$test$;

set local role authenticated;
do $test$
declare
  v_workspace uuid := current_setting('test.cov_workspace')::uuid;
begin
  if exists (select from public.venue_locations where workspace_id = v_workspace) then
    raise exception 'MFA bypass: venue_locations readable at aal1';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.cov_user'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if not exists (select from public.venue_locations where workspace_id = v_workspace) then
    raise exception 'MFA regression: venue_locations hidden at aal2';
  end if;
end
$test$;

rollback;
