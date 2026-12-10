-- P-03 (perf): put a signed `mfa_enrolled` claim in every access token so the
-- middleware can decide "MFA pending" from locally verified JWT claims instead
-- of a network getUser() on every protected HTML load.
-- Computed at mint time from auth.mfa_factors; a token minted before a factor
-- was verified elsewhere stays `false` until its expiry (<= JWT exp). RLS keeps
-- enforcing MFA from the live table via public.mfa_satisfied(), so data stays gated.
-- Any failure fails open to the original claims (no `mfa_enrolled`), and the
-- middleware then falls back to getUser().
--
-- Rollback: re-run the previous definition from 20261227120300_admin_panel_rpcs.sql
-- (identical minus the v_claims/mfa_enrolled lines).

create or replace function public.auth_hook_custom_access_token(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid;
  v_method text := coalesce(event ->> 'authentication_method', '');
  v_is_admin boolean;
  v_claims jsonb := event -> 'claims';
begin
  begin
    v_user := (event ->> 'user_id')::uuid;
  exception when others then
    return jsonb_build_object('claims', event -> 'claims');
  end;
  -- M4: any unexpected error here must not lock every user (admins too) out
  -- of sign-in and refresh. Fail open to the original claims and log it; the
  -- app layer (login action, callback, gate) still blocks suspended users.
  begin
    v_is_admin := exists (select 1 from public.app_admins a where a.user_id = v_user);
    if public.is_user_suspended(v_user) then
      return jsonb_build_object('error', jsonb_build_object(
        'http_code', 403, 'message', 'Nalog je suspendovan'));
    end if;
    if not v_is_admin
       and v_method not in ('token_refresh', 'totp', 'mfa/totp')
       and not coalesce((select s.login_enabled from public.app_settings s where s.id), true) then
      return jsonb_build_object('error', jsonb_build_object(
        'http_code', 403, 'message', 'Prijava je trenutno isključena'));
    end if;
    v_claims := jsonb_set(v_claims, '{mfa_enrolled}', to_jsonb(exists (
      select 1 from auth.mfa_factors f where f.user_id = v_user and f.status = 'verified'
    )));
  exception when others then
    raise warning 'auth_hook_custom_access_token failed open: % (%)', sqlerrm, sqlstate;
    v_claims := event -> 'claims';
  end;
  return jsonb_build_object('claims', v_claims);
end
$function$;
