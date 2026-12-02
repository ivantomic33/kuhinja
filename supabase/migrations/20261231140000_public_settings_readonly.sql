-- app_public_settings() is callable by anon (login/register/middleware read it on
-- every request) and used to run app_settings_repair() first, i.e. an anonymous
-- request could UPDATE app_settings and INSERT into admin_audit_log
-- (security audit #23). Now:
--   * the public read never writes: expired switches are applied in the
--     returned values only (maintenance past auto_off_at reads as off, a
--     confirmation pause past resume_at reads as on);
--   * the stored row is repaired (with its audit entries) only when an app
--     admin is the caller - admin_overview and the admin setters all go
--     through this function, so the panel still shows the repaired state.
-- Re-runnable (create or replace).

-- Record the real switch-off moment instead of whenever the repair ran.
create or replace function public.app_settings_repair()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_count integer;
begin
  update public.app_settings
  set email_confirmation_required = true,
      email_confirmation_resume_at = null,
      updated_at = now(),
      updated_by = null
  where id
    and not email_confirmation_required
    and email_confirmation_resume_at <= now();
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform public.admin_audit_system('settings.confirmation_auto_on',
      'Potvrda emaila se sama uključila', 'Automatsko uključivanje posle isteka');
  end if;

  update public.app_settings
  set maintenance_enabled = false,
      maintenance_last_off_at = maintenance_auto_off_at,
      updated_at = now(),
      updated_by = null
  where id
    and maintenance_enabled
    and maintenance_auto_off_at <= now();
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform public.admin_audit_system('settings.maintenance_auto_off',
      'Održavanje se samo isključilo', 'Automatsko isključivanje posle isteka');
  end if;
end
$fn$;

-- Flags needed by login/register/middleware. Contains no personal data.
create or replace function public.app_public_settings()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  s public.app_settings;
  v_now timestamptz := now();
  v_maintenance boolean;
  v_confirmation boolean;
begin
  -- Anonymous and ordinary callers only read; is_app_admin() is false for them.
  if auth.uid() is not null and public.is_app_admin() then
    perform public.app_settings_repair();
  end if;

  select * into s from public.app_settings where id;
  if not found then
    return jsonb_build_object('login_enabled', true, 'signup_enabled', true,
      'email_confirmation_required', true,
      'maintenance', jsonb_build_object('enabled', false));
  end if;

  v_maintenance := s.maintenance_enabled
    and not coalesce(s.maintenance_auto_off_at <= v_now, false);
  v_confirmation := s.email_confirmation_required
    or coalesce(s.email_confirmation_resume_at <= v_now, false);

  return jsonb_build_object(
    'login_enabled', s.login_enabled,
    'signup_enabled', s.signup_enabled,
    'email_confirmation_required', v_confirmation,
    'email_confirmation_resume_at', case when v_confirmation then null else s.email_confirmation_resume_at end,
    'maintenance', jsonb_build_object(
      'enabled', v_maintenance,
      'title', s.maintenance_title,
      'message', s.maintenance_message,
      'eta', s.maintenance_eta
    )
  );
end
$fn$;

-- create or replace keeps existing grants; restate them so a fresh apply matches.
revoke all on function public.app_settings_repair() from public, anon, authenticated, service_role;
revoke all on function public.app_public_settings() from public;
grant execute on function public.app_public_settings() to anon, authenticated, service_role;
