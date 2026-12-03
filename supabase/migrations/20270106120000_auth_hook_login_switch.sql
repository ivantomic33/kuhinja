-- SECURITY_REVIEW #16: while the "sign-in" switch is off, the Google OAuth
-- admin exception could still create brand-new auth.users rows. The
-- before-user-created hook now refuses every new account while login is off.
-- Existing admins are unaffected (they already exist); the custom-access-token
-- hook still decides who may sign in. Grants from 20261227120000 are kept by
-- `create or replace`.

create or replace function public.auth_hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_email text := lower(btrim(coalesce(event #>> '{user,email}', '')));
begin
  if not coalesce((select s.login_enabled from public.app_settings s where s.id), true) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Prijava je trenutno isključena'));
  end if;
  if coalesce((select s.signup_enabled from public.app_settings s where s.id), true) then
    return '{}'::jsonb;
  end if;
  if v_email <> '' and exists (
    select 1 from public.workspace_invites wi
    where wi.email = v_email and wi.accepted_at is null and wi.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'Registracija je trenutno zatvorena'));
end
$fn$;
