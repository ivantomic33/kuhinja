-- User 2FA (Podešavanja → Bezbednost): a user with a verified MFA factor
-- (TOTP app or SMS) gets no table data until the session is aal2. The app
-- redirects such sessions to /login/2fa; this closes the direct-API path
-- (anon key + password-only session).
--
-- Excluded: legal_consents is written during password sign-in, before the
-- second step (persistPendingLegalConsent). Login-time RPCs are security definer.
-- Tables created after this migration need the same policy (re-run the loop).

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    )
$fn$;

revoke all on function public.mfa_satisfied() from public;
grant execute on function public.mfa_satisfied() to anon, authenticated;

do $do$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and c.relname <> 'legal_consents'
  loop
    execute format('drop policy if exists mfa_required on public.%I', r.relname);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated
         using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))',
      r.relname
    );
  end loop;
end
$do$;
