-- ONE-TIME bootstrap of the first admin panel owner (decision round 2).
--
-- * NOT a migration and never run automatically. The app never grants admin.
-- * Run it by hand in the Supabase SQL editor (as the postgres/dashboard role)
--   AFTER migrations 20261227120000..20261227120300 are applied and AFTER the
--   person has registered and confirmed their account normally.
-- * Replace the placeholder e-mail below. Do NOT commit a real address.
-- * Idempotent: running it twice keeps one owner row and one audit row.
-- * It refuses to run if an owner already exists (use the panel instead).
--   Break-glass recovery when the only owner lost access is described in
--   docs/security/admin-panel.md.
do $first_owner$
declare
  v_email constant text := lower(btrim('OWNER_EMAIL@example.com'));  -- <-- replace
  v_user uuid;
begin
  if v_email = 'owner_email@example.com' then
    raise exception 'Replace OWNER_EMAIL@example.com with the owner''s e-mail first.';
  end if;

  select u.id into v_user from auth.users u where lower(u.email) = v_email;
  if v_user is null then
    raise exception 'No auth.users row for %. Register and confirm the account first.', v_email;
  end if;
  -- Security review L1: never bootstrap an owner on an unconfirmed address.
  if not exists (select 1 from auth.users u where u.id = v_user and u.email_confirmed_at is not null) then
    raise exception 'E-mail % is not confirmed yet. Confirm it first.', v_email;
  end if;

  if exists (select 1 from public.app_admins a where a.role = 'owner' and a.user_id <> v_user) then
    raise exception 'An owner already exists; add more admins from /admin/admini.';
  end if;

  if exists (select 1 from public.app_admins a where a.user_id = v_user and a.role = 'owner') then
    raise notice 'Already owner: %', v_email;
    return;
  end if;

  insert into public.app_admins (user_id, role, created_by)
  values (v_user, 'owner', null)
  on conflict (user_id) do update set role = 'owner', updated_at = now();

  perform public.admin_audit_system(
    'admin.bootstrap_owner',
    'Prvi vlasnik admin panela dodat ručnim SQL skriptom',
    'Jednokratno postavljanje prvog vlasnika',
    jsonb_build_object('user_id', v_user)
  );
  raise notice 'Owner added: %. Next: sign in, enroll 2FA at /admin/2fa.', v_email;
end
$first_owner$;
