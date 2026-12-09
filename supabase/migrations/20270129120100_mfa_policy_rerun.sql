-- Update 2.1, group 2 (S2): every public table with RLS gets the restrictive
-- mfa_required policy. 20270120120000_api_mfa.sql re-ran the loop once, but
-- venue_locations (20270121120000) and stock_level_locations (20270122140000)
-- were created afterwards without it. The loop now lives in one function so a
-- new migration adds the policy with one line:
--   select tenant_private.ensure_mfa_required_policies();
--
-- Intentionally without the policy:
--   public.legal_consents      written during password sign-in, before the second step.
--   billing_archive.*, tenant_private.auth_rate_limits
--                              outside schema public, RLS on, no policies and no grants
--                              for authenticated: already deny-all.
-- public.marketing_campaign_sends has no policies/grants; the policy on it is harmless.

create or replace function tenant_private.ensure_mfa_required_policies()
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and c.relname <> 'legal_consents'
  loop
    execute pg_catalog.format('drop policy if exists mfa_required on public.%I', r.relname);
    execute pg_catalog.format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated
         using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))',
      r.relname
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$fn$;

revoke all on function tenant_private.ensure_mfa_required_policies() from public, anon, authenticated, service_role;

select tenant_private.ensure_mfa_required_policies();
