-- Run against a disposable, fully migrated Supabase database as postgres:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/search_path_definers.sql
-- Update 2.1 group 7: every SECURITY DEFINER function in public/tenant_private
-- pins an empty search_path, and the converted families still work.
-- No fixtures survive this transaction.
begin;

do $test$
declare
  v_bad text;
  v_user uuid := gen_random_uuid();
  v_ws uuid;
  v_venue uuid;
  v_ingredient uuid;
begin
  -- Postgres prints an empty path as search_path="" (or search_path= on old versions).
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ')
  into v_bad
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef
    and n.nspname in ('public', 'tenant_private')
    and not exists (
      select 1 from unnest(coalesce(p.proconfig, '{}')) c
      where c in ('search_path=""', 'search_path=')
    );
  if v_bad is not null then
    raise exception 'definer functions without an empty search_path: %', v_bad;
  end if;

  -- Grants unchanged on representative RPCs.
  if not has_function_privilege('authenticated', 'public.is_member(uuid, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.accept_workspace_invite(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.list_workspace_members(uuid)', 'execute')
     or has_function_privilege('anon', 'public.claim_billing_lock(text, text)', 'execute')
     or has_function_privilege('authenticated', 'tenant_private.workspace_member_limit(uuid)', 'execute') then
    raise exception 'grants changed by the search_path migration';
  end if;

  -- Trigger families: signup (handle_new_user, set_*_workspace_*), ingredient
  -- price history (log_ingredient_price_change), stock (adjust_stock).
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_user, v_user::text || '@search-path.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_ws from public.workspace_members where user_id = v_user and role = 'owner';
  select id into strict v_venue from public.venues where workspace_id = v_ws;
  insert into public.ingredients (venue_id, name, unit, price) values (v_venue, 'Brasno', 'kg', 1)
  returning id into v_ingredient;
  if (select workspace_id from public.ingredients where id = v_ingredient) is distinct from v_ws then
    raise exception 'set_workspace_id trigger did not fire';
  end if;

  perform set_config('test.user', v_user::text, true);
  perform set_config('test.ws', v_ws::text, true);
end
$test$;

set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('test.user'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  if not public.is_member(current_setting('test.ws')::uuid, 'owner') then
    raise exception 'is_member broke';
  end if;
  if (select count(*) from public.list_workspace_members(current_setting('test.ws')::uuid)) <> 1 then
    raise exception 'list_workspace_members broke';
  end if;
  if public.workspace_member_seat_count(current_setting('test.ws')::uuid) < 1 then
    raise exception 'workspace_member_seat_count broke';
  end if;
end
$test$;
reset role;

rollback;
