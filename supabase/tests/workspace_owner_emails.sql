-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/workspace_owner_emails.sql
-- Update 2.1 group 14b: owner + manager emails in one call, service_role only.
-- No fixtures survive this transaction.
begin;

do $test$
declare
  v_owner uuid := gen_random_uuid();
  v_manager uuid := gen_random_uuid();
  v_cook uuid := gen_random_uuid();
  v_ws uuid;
  v_emails text[];
begin
  if has_function_privilege('anon', 'public.workspace_owner_emails(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.workspace_owner_emails(uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.workspace_owner_emails(uuid)', 'execute') then
    raise exception 'workspace_owner_emails must be service_role only';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) values
    (v_owner, 'owner-' || v_owner::text || '@emails.invalid', '{}', '{}', now(), now()),
    (v_manager, 'manager-' || v_manager::text || '@emails.invalid', '{}', '{}', now(), now()),
    (v_cook, 'cook-' || v_cook::text || '@emails.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_ws from public.workspace_members where user_id = v_owner and role = 'owner';
  insert into public.workspace_members (workspace_id, user_id, role) values
    (v_ws, v_manager, 'manager'),
    (v_ws, v_cook, 'cook');

  v_emails := public.workspace_owner_emails(v_ws);
  if v_emails is distinct from array(
    select unnest(array['owner-' || v_owner::text || '@emails.invalid', 'manager-' || v_manager::text || '@emails.invalid']) e order by e
  ) then
    raise exception 'expected owner + manager only, got %', v_emails;
  end if;
  if public.workspace_owner_emails(gen_random_uuid()) <> '{}' then
    raise exception 'unknown workspace must give an empty array';
  end if;
end
$test$;

rollback;
