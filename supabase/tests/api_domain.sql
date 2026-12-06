-- Run as postgres against a disposable, fully migrated Supabase database:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/api_domain.sql
-- All fixtures and mutations roll back. No provider calls are made.
begin;
do $test$
declare
  v_owner uuid := gen_random_uuid();
  v_cook uuid := gen_random_uuid();
  v_paid uuid;
  v_free uuid;
begin
  insert into auth.users(id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_owner, v_owner::text || '@domain-audit.invalid', '{}', '{}', now(), now()),
    (v_cook, v_cook::text || '@domain-audit.invalid', '{}', '{}', now(), now());
  select workspace_id into strict v_paid from public.workspace_members where user_id = v_owner and role = 'owner';
  select workspace_id into strict v_free from public.workspace_members where user_id = v_cook and role = 'owner';
  insert into public.manual_entitlements(user_id, plan, reason) values (v_owner, 'pro', 'Disposable API audit fixture');
  insert into public.workspace_members(workspace_id, user_id, role) values (v_paid, v_cook, 'cook');
  perform set_config('test.domain_paid', v_paid::text, true);
  perform set_config('test.domain_free', v_free::text, true);
  perform set_config('test.domain_cook', v_cook::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_cook, 'role', 'authenticated', 'aal', 'aal1')::text, true);
end $test$;

set local role authenticated;
do $test$
declare
  v_paid uuid := current_setting('test.domain_paid')::uuid;
  v_free uuid := current_setting('test.domain_free')::uuid;
  v_cook uuid := current_setting('test.domain_cook')::uuid;
  v_foreign uuid := gen_random_uuid();
  v_row record;
begin
  if public.workspace_plan(v_paid) <> 'pro' or public.workspace_plan(v_free) <> 'free' then
    raise exception 'Workspace plan must follow its owner';
  end if;
  begin
    perform public.workspace_plan(v_foreign);
    raise exception 'Workspace plan exposed another tenant';
  exception when insufficient_privilege then null; end;
  select * into strict v_row from public.workspace_feature_access(array[v_foreign], 'allergens');
  if v_row.member_ok or v_row.has_feature then raise exception 'Feature batch exposed another tenant'; end if;
  select * into strict v_row from public.workspace_feature_access(array[v_paid, v_paid], 'allergens');
  if not v_row.member_ok or not v_row.has_feature then raise exception 'Feature batch rejected paid member'; end if;
  begin
    perform public.workspace_feature_access(array_fill(v_paid, array[201]), 'allergens');
    raise exception 'Feature batch accepted an oversized array';
  exception when invalid_parameter_value then null; end;
  insert into public.haccp_entries(workspace_id, kind, point, created_by)
  values (v_paid, 'cleaning', 'Paid kitchen fixture', v_cook);
  begin
    insert into public.haccp_entries(workspace_id, kind, point, created_by)
    values (v_free, 'cleaning', 'Free kitchen must fail', v_cook);
    raise exception 'HACCP paid access bypass';
  exception when insufficient_privilege then null; end;
  if has_function_privilege('authenticated', 'public.claim_google_review_sync(uuid,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.save_google_review_sync(uuid,text,uuid,jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.save_google_review_reply(uuid,text,uuid,text)', 'EXECUTE') then
    raise exception 'Service-only review RPC exposed to clients';
  end if;
end $test$;
reset role;

do $test$
declare
  v_workspace uuid := current_setting('test.domain_paid')::uuid;
  v_connection uuid;
  v_claim uuid;
  v_alerted jsonb;
  v_review uuid;
  v_payload jsonb;
begin
  insert into public.google_connections(workspace_id, status, location_name, token_ciphertext, connected_at)
  values (v_workspace, 'active', 'accounts/1/locations/2', 'fixture', now() - interval '1 day') returning id into v_connection;
  v_claim := public.claim_google_review_sync(v_connection, 'accounts/1/locations/2');
  if v_claim is null or public.claim_google_review_sync(v_connection, 'accounts/1/locations/2') is not null then
    raise exception 'Concurrent sync lease accepted twice';
  end if;
  v_payload := jsonb_build_array(jsonb_build_object(
    'googleReviewId', 'fresh', 'rating', 2, 'comment', 'Fixture', 'reviewerName', 'Guest',
    'createdAt', now(), 'updatedAt', now(), 'replyComment', null, 'replyUpdatedAt', null));
  begin
    perform public.save_google_review_sync(v_connection, 'accounts/1/locations/2', v_claim,
      v_payload || jsonb_build_array(jsonb_build_object('googleReviewId', 'invalid', 'rating', 6, 'createdAt', now(), 'updatedAt', now())));
    raise exception 'Invalid review must fail the transaction';
  exception when check_violation then null; end;
  if exists(select from public.google_reviews where workspace_id = v_workspace)
    or exists(select from public.google_connections where id = v_connection and last_sync_at is not null) then
    raise exception 'Failed sync partially committed';
  end if;
  v_alerted := public.save_google_review_sync(v_connection, 'accounts/1/locations/2', v_claim, v_payload);
  if v_alerted <> '["fresh"]'::jsonb then raise exception 'New negative review did not create one alert'; end if;
  select id into strict v_review from public.google_reviews where workspace_id = v_workspace and google_review_id = 'fresh';
  perform public.save_google_review_reply(v_connection, 'accounts/1/locations/2', v_review, 'Thank you');
  if not exists(select from public.google_reviews where id = v_review and reply_comment = 'Thank you')
    or exists(select from public.alerts where subject_id = v_review and read_at is null) then
    raise exception 'Reply and alert state did not commit together';
  end if;
  update public.google_connections set last_sync_at = now() - interval '3 minutes' where id = v_connection;
  v_claim := public.claim_google_review_sync(v_connection, 'accounts/1/locations/2');
  perform public.save_google_review_reply(v_connection, 'accounts/1/locations/2', v_review, 'Newer local reply');
  perform public.save_google_review_sync(v_connection, 'accounts/1/locations/2', v_claim, v_payload);
  if not exists(select from public.google_reviews where id = v_review and reply_comment = 'Newer local reply') then
    raise exception 'Stale sync erased a concurrent local reply';
  end if;
  update public.google_connections set last_sync_at = now() - interval '3 minutes' where id = v_connection;
  v_claim := public.claim_google_review_sync(v_connection, 'accounts/1/locations/2');
  update public.google_connections set token_ciphertext = 'new-token', connected_at = now() + interval '1 second'
  where id = v_connection;
  if exists(select from public.google_connections where id = v_connection and (sync_claim is not null or sync_started_at is not null)) then
    raise exception 'Same-location reconnect retained an old lease';
  end if;
  if not exists(select from public.google_reviews where id = v_review) then
    raise exception 'Same-location reconnect deleted the same restaurant reviews';
  end if;
  begin
    perform public.save_google_review_sync(v_connection, 'accounts/1/locations/2', v_claim, v_payload);
    raise exception 'Old worker committed after same-location reconnect';
  exception when serialization_failure then null; end;
  update public.google_connections set location_name = 'accounts/1/locations/3' where id = v_connection;
  if exists(select from public.google_reviews where workspace_id = v_workspace)
    or exists(select from public.alerts where workspace_id = v_workspace and kind = 'review_negative') then
    raise exception 'Location replacement retained old reviews';
  end if;
  begin
    perform public.save_google_review_sync(v_connection, 'accounts/1/locations/2', v_claim, v_payload);
    raise exception 'Stale sync repopulated a replaced location';
  exception when serialization_failure then null; end;
  insert into public.google_reviews(workspace_id, google_review_id, created_at_google, updated_at_google)
  values (v_workspace, 'disconnect', now(), now());
  delete from public.google_connections where id = v_connection;
  if exists(select from public.google_reviews where workspace_id = v_workspace) then
    raise exception 'Disconnect retained cached reviews';
  end if;
end $test$;
rollback;
