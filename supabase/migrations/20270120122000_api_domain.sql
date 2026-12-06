-- Workspace members use their owner's kitchen plan without exposing billing data.
create or replace function public.workspace_plan(p_workspace_id uuid)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  v_owner uuid;
  v_plan text;
begin
  if current_setting('role') <> 'service_role'
     and not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select user_id into v_owner from public.workspace_members
  where workspace_id = p_workspace_id and role = 'owner'
  order by created_at, user_id limit 1;
  if v_owner is null then
    raise exception 'Workspace owner not found' using errcode = '42501';
  end if;
  select plan into v_plan from public.billing_entitlement_row(v_owner);
  return case coalesce(v_plan, 'free')
    when 'starter' then 'pro' when 'team' then 'business' when 'advanced' then 'business'
    else coalesce(v_plan, 'free') end;
end;
$$;
revoke all on function public.workspace_plan(uuid) from public, anon, authenticated;
grant execute on function public.workspace_plan(uuid) to authenticated, service_role;

create or replace function public.workspace_feature_access(p_workspace_ids uuid[], p_feature text)
returns table(workspace_id uuid, member_ok boolean, has_feature boolean)
language plpgsql stable security invoker set search_path = public
as $$
begin
  if p_workspace_ids is null or cardinality(p_workspace_ids) not between 1 and 200
     or array_position(p_workspace_ids, null) is not null
     or p_feature is null or length(trim(p_feature)) not between 1 and 100 then
    raise exception 'INVALID_WORKSPACES' using errcode = '22023';
  end if;
  if auth.uid() is null then raise exception 'Access denied' using errcode = '42501'; end if;
  return query
  select ids.id, public.is_member(ids.id, 'cook'),
    case when public.is_member(ids.id, 'cook') then public.workspace_has_feature(ids.id, p_feature) else false end
  from (select distinct unnest(p_workspace_ids) as id) ids;
end;
$$;
revoke all on function public.workspace_feature_access(uuid[], text) from public, anon, authenticated;
grant execute on function public.workspace_feature_access(uuid[], text) to authenticated;

-- Direct PostgREST access must enforce the same paid HACCP access as the app.
drop policy if exists haccp_entries_require_paid_access on public.haccp_entries;
create policy haccp_entries_require_paid_access on public.haccp_entries as restrictive
  for all to authenticated using (
    case when public.is_member(workspace_id, 'cook')
      then public.workspace_plan(workspace_id) in ('pro', 'business') else false end
  ) with check (
    case when public.is_member(workspace_id, 'cook')
      then public.workspace_plan(workspace_id) in ('pro', 'business') else false end
  );

alter table public.google_connections add column if not exists sync_claim uuid;
alter table public.google_connections add column if not exists sync_started_at timestamptz;

-- Changing/disconnecting a Google location removes its cached rows atomically.
create or replace function public.clear_replaced_google_reviews()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_workspace uuid;
begin
  if tg_op = 'UPDATE' and new.location_name is not distinct from old.location_name then
    if new.token_ciphertext is distinct from old.token_ciphertext
       or new.connected_at is distinct from old.connected_at then
      update public.google_connections set sync_claim = null, sync_started_at = null, last_sync_at = null
      where id = new.id;
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then v_workspace := old.workspace_id;
  else v_workspace := new.workspace_id; end if;
  delete from public.alerts where workspace_id = v_workspace and kind = 'review_negative';
  delete from public.google_reviews where workspace_id = v_workspace;
  if tg_op = 'DELETE' then return old; end if;
  update public.google_connections set sync_claim = null, sync_started_at = null, last_sync_at = null
  where id = new.id;
  return new;
end;
$$;
revoke all on function public.clear_replaced_google_reviews() from public, anon, authenticated;
drop trigger if exists google_connection_clear_reviews on public.google_connections;
create trigger google_connection_clear_reviews
  after insert or update of location_name, token_ciphertext, connected_at or delete on public.google_connections
  for each row execute function public.clear_replaced_google_reviews();

-- One provider fetch per connection, even across server instances.
create or replace function public.claim_google_review_sync(p_connection_id uuid, p_location_name text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_claim uuid := gen_random_uuid();
begin
  update public.google_connections set sync_claim = v_claim, sync_started_at = now()
  where id = p_connection_id and status = 'active' and location_name = p_location_name
    and (last_sync_at is null or last_sync_at <= now() - interval '2 minutes')
    and (sync_started_at is null or sync_started_at <= now() - interval '5 minutes');
  if not found then return null; end if;
  return v_claim;
end;
$$;

-- Commit fetched rows, new alerts and sync checkpoint as one bounded operation.
create or replace function public.save_google_review_sync(
  p_connection_id uuid, p_location_name text, p_claim uuid, p_reviews jsonb
)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_connection public.google_connections%rowtype;
  v_new_ids text[];
  v_alert_ids uuid[];
begin
  select * into v_connection from public.google_connections
  where id = p_connection_id and status = 'active' and location_name = p_location_name
    and sync_claim = p_claim
  for update;
  if not found then raise exception 'GOOGLE_CONNECTION_CHANGED' using errcode = '40001'; end if;
  if jsonb_typeof(p_reviews) is distinct from 'array' or jsonb_array_length(p_reviews) > 200 then
    raise exception 'INVALID_REVIEWS' using errcode = '22023';
  end if;

  select coalesce(array_agg(r->>'googleReviewId'), array[]::text[]) into v_new_ids
  from jsonb_array_elements(p_reviews) r
  where (r->>'rating')::integer between 1 and 3
    and (r->>'createdAt')::timestamptz >= v_connection.connected_at
    and nullif(trim(r->>'replyComment'), '') is null
    and not exists (select 1 from public.google_reviews g
      where g.workspace_id = v_connection.workspace_id and g.google_review_id = r->>'googleReviewId');

  insert into public.google_reviews as existing (
    workspace_id, google_review_id, rating, comment, reviewer_name, created_at_google,
    updated_at_google, reply_comment, reply_updated_at, synced_at
  )
  select v_connection.workspace_id, r->>'googleReviewId', (r->>'rating')::smallint,
    r->>'comment', r->>'reviewerName', (r->>'createdAt')::timestamptz,
    (r->>'updatedAt')::timestamptz, r->>'replyComment', (r->>'replyUpdatedAt')::timestamptz,
    v_connection.sync_started_at
  from jsonb_array_elements(p_reviews) r
  on conflict (workspace_id, google_review_id) do update set
    rating = excluded.rating, comment = excluded.comment, reviewer_name = excluded.reviewer_name,
    created_at_google = excluded.created_at_google, updated_at_google = excluded.updated_at_google,
    reply_comment = case when existing.reply_updated_at >= v_connection.sync_started_at
      or existing.reply_updated_at > excluded.reply_updated_at
      then existing.reply_comment else excluded.reply_comment end,
    reply_updated_at = case when existing.reply_updated_at >= v_connection.sync_started_at
      or existing.reply_updated_at > excluded.reply_updated_at
      then existing.reply_updated_at else excluded.reply_updated_at end,
    synced_at = excluded.synced_at;

  with added as (
    insert into public.alerts (workspace_id, kind, subject_id, payload)
    select v_connection.workspace_id, 'review_negative', g.id,
      jsonb_build_object('rating', g.rating, 'reviewer', g.reviewer_name,
        'excerpt', left(g.comment, 200), 'created_at', g.created_at_google)
    from public.google_reviews g
    where g.workspace_id = v_connection.workspace_id and g.google_review_id = any(v_new_ids)
    on conflict (kind, subject_id) where read_at is null do nothing
    returning subject_id
  ) select coalesce(array_agg(subject_id), array[]::uuid[]) into v_alert_ids from added;

  update public.google_connections set last_sync_at = sync_started_at,
    last_error = null, updated_at = now(), sync_claim = null, sync_started_at = null
  where id = p_connection_id;
  return coalesce((select jsonb_agg(google_review_id) from public.google_reviews
    where id = any(v_alert_ids)), '[]'::jsonb);
end;
$$;

create or replace function public.save_google_review_reply(
  p_connection_id uuid, p_location_name text, p_review_id uuid, p_comment text
)
returns void language plpgsql security definer set search_path = public
as $$
declare v_workspace uuid;
begin
  select workspace_id into v_workspace from public.google_connections
  where id = p_connection_id and status = 'active' and location_name = p_location_name for update;
  if not found then raise exception 'GOOGLE_CONNECTION_CHANGED' using errcode = '40001'; end if;
  if p_comment is null or length(trim(p_comment)) not between 1 and 4096 then
    raise exception 'INVALID_COMMENT' using errcode = '22023';
  end if;
  update public.google_reviews set reply_comment = p_comment, reply_updated_at = now()
  where id = p_review_id and workspace_id = v_workspace;
  if not found then raise exception 'REVIEW_NOT_FOUND' using errcode = 'P0002'; end if;
  update public.alerts set read_at = now()
  where workspace_id = v_workspace and kind = 'review_negative' and subject_id = p_review_id and read_at is null;
end;
$$;

revoke all on function public.claim_google_review_sync(uuid, text),
  public.save_google_review_sync(uuid, text, uuid, jsonb),
  public.save_google_review_reply(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_google_review_sync(uuid, text),
  public.save_google_review_sync(uuid, text, uuid, jsonb),
  public.save_google_review_reply(uuid, text, uuid, text) to service_role;
