-- Production had no service_role privileges on most public tables (profiles,
-- workspaces, ...), so every createAdminClient() read failed with 42501
-- (checkout: "Checkout profile lookup failed: permission denied for table profiles").
-- Restore Supabase's default service_role access only where service_role has no
-- privilege at all; tables a migration deliberately narrowed keep their grants.

do $$
declare
  r record;
  -- 20261227120000 / 20261227120100: no service_role access by design.
  locked text[] := array['admin_audit_log', 'admin_banner_dismissals', 'manual_entitlements'];
  -- 20261227120300: writes only through audited definer RPCs, reads allowed.
  read_only text[] := array['app_admins', 'admin_invites', 'app_settings', 'admin_notes',
                            'account_suspensions', 'admin_banners'];
begin
  for r in
    select c.relname, c.relkind
    from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and not exists (
        select 1 from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
        where a.grantee = 'service_role'::regrole
      )
  loop
    if r.relname = any(locked) or r.relname = 'admin_audit_log_id_seq' then
      continue;
    elsif r.relkind = 'S' then
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    elsif r.relkind in ('v', 'm') or r.relname = any(read_only) then
      execute format('grant select on public.%I to service_role', r.relname);
    else
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
    end if;
  end loop;
end
$$;

-- New tables/sequences created by migrations get the same service_role access.
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public grant usage, select on sequences to service_role;
