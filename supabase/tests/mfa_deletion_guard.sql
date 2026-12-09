-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/mfa_deletion_guard.sql
-- Update 2.1 group 1: authorize_billing_account_deletion needs aal2 when a factor exists.
-- All fixtures and mutations are rolled back.
begin;

do $test$
declare
  v_user uuid := gen_random_uuid();
  v_plain uuid := gen_random_uuid();
  v_session uuid := gen_random_uuid();
  v_plain_session uuid := gen_random_uuid();
  v_token uuid := gen_random_uuid();
  v_plain_token uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@delete-guard.invalid', '{}', '{}', now(), now()),
         (v_plain, v_plain::text || '@delete-guard.invalid', '{}', '{}', now(), now());
  insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values (gen_random_uuid(), v_user, 'totp', 'verified', 'audit-fixture', now(), now());
  insert into auth.sessions (id, user_id, created_at, updated_at, aal)
  values (v_session, v_user, now(), now(), 'aal1'),
         (v_plain_session, v_plain, now(), now(), 'aal1');
  insert into public.billing_locks (key, token, expires_at)
  values ('customer:' || v_user, v_token, now() + interval '5 minutes'),
         ('customer:' || v_plain, v_plain_token, now() + interval '5 minutes');

  if public.authorize_billing_account_deletion(v_user, v_session, v_token) then
    raise exception 'MFA bypass: aal1 session authorized deletion for a factor user';
  end if;
  update auth.sessions set aal = 'aal2' where id = v_session;
  if not public.authorize_billing_account_deletion(v_user, v_session, v_token) then
    raise exception 'MFA regression: aal2 session cannot authorize deletion';
  end if;
  if not public.authorize_billing_account_deletion(v_plain, v_plain_session, v_plain_token) then
    raise exception 'MFA regression: user without factors cannot authorize deletion';
  end if;
end
$test$;

rollback;
