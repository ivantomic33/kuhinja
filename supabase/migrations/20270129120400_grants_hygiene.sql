-- Update 2.1 group 6: grants hygiene (S17, S18, S19).
--
-- !! DEFAULT PRIVILEGES CHANGE (6b) !!
-- From this migration on, tables, sequences and functions that the migration
-- owner (postgres) creates in schema public are NOT granted to anon or
-- authenticated automatically, and new functions are no longer executable by
-- PUBLIC. Every new table/function needs explicit GRANTs in its migration.
-- service_role keeps its Supabase default grants.
--
-- 6a. workspace_invites: column-level INSERT grant, server-forced expiry and
--     accepted_* values, new invited_by column, removing a member deletes the
--     invites they sent that are still pending.
-- 6b. pilot_access, recipe_allergens and stock_requests get exactly the
--     privileges the app uses (no TRUNCATE/REFERENCES/TRIGGER).
-- 6c. login_event_record_for (service_role only) replaces the client-callable
--     login_event_record, so the audit IP comes from the server request.
--     Admin RPCs with p_ip/p_user_agent stay as they are (they need the admin's
--     auth.uid()/aal2); an admin calling PostgREST directly can still forge
--     their own audit IP, the row keeps the real auth.uid().

-- =====================================================================
-- 6a. workspace_invites
-- =====================================================================
alter table public.workspace_invites
  add column if not exists invited_by uuid references auth.users (id) on delete set null default auth.uid();
-- The app no longer sends expires_at (the trigger sets it for authenticated);
-- the default keeps service-side inserts valid with the same 7 days.
alter table public.workspace_invites alter column expires_at set default now() + interval '7 days';

revoke insert on public.workspace_invites from public, anon, authenticated;
grant insert (workspace_id, email, role, token_hash) on public.workspace_invites to authenticated;

create index if not exists workspace_invites_invited_by_idx
  on public.workspace_invites (workspace_id, invited_by) where accepted_at is null;

-- Latest definition: 20261213120200_tenant_isolation.sql. Same checks; for
-- authenticated callers the server now owns expiry, acceptance and inviter.
create or replace function public.enforce_workspace_invite_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('role') = 'authenticated' then
    if not public.is_member(new.workspace_id, 'manager')
       or new.accepted_at is not null or new.accepted_by is not null then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    perform from public.workspaces w where w.id = new.workspace_id for update;
    if tenant_private.workspace_member_seat_count(new.workspace_id)
         >= coalesce(tenant_private.workspace_member_limit(new.workspace_id), 1) then
      raise exception 'MEMBER_LIMIT' using errcode = 'P0001';
    end if;
    -- Keep in sync with INVITE_TTL_MS in lib/workspace/invite-token.ts.
    new.expires_at := now() + interval '7 days';
    new.accepted_at := null;
    new.accepted_by := null;
    new.invited_by := auth.uid();
  end if;
  return new;
end;
$$;

-- Removing a member (any path: removeMemberAction, leaving, account deletion
-- while the user row still exists) deletes the invites they sent that are
-- still pending. Old rows have invited_by null and are not touched.
create or replace function public.workspace_member_revoke_invites()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.workspace_invites i
  where i.workspace_id = old.workspace_id
    and i.invited_by = old.user_id
    and i.accepted_at is null;
  return old;
end;
$$;
revoke all on function public.workspace_member_revoke_invites() from public, anon, authenticated;

drop trigger if exists workspace_members_revoke_invites on public.workspace_members;
create trigger workspace_members_revoke_invites
  after delete on public.workspace_members
  for each row execute function public.workspace_member_revoke_invites();

-- =====================================================================
-- 6b. Over-broad grants
-- =====================================================================
-- pilot_access: legacy, read-only for the owner (RLS: own row only).
revoke all on public.pilot_access from anon, authenticated;
grant select on public.pilot_access to authenticated;

-- recipe_allergens: security_invoker view, not updatable.
revoke all on public.recipe_allergens from anon, authenticated;
grant select on public.recipe_allergens to authenticated;

-- stock_requests: keep the app's DML, drop TRUNCATE/REFERENCES/TRIGGER.
revoke all on public.stock_requests from anon, authenticated;
grant select, insert, update, delete on public.stock_requests to authenticated;

-- Future objects created by the migration owner. Per-schema defaults only add
-- to the global ones, so PUBLIC's EXECUTE on functions is revoked globally.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- =====================================================================
-- 6c. Login events: IP from the server, not the client
-- =====================================================================
-- Same checks as login_event_record (20270103120000_admin_ops.sql): the session
-- belongs to the user and was created within 10 minutes; login_event_insert
-- dedupes on session_id with the auth.sessions trigger.
create or replace function public.login_event_record_for(
  p_user_id uuid,
  p_session_id uuid,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_user_id is null or p_session_id is null then
    return;
  end if;
  if not exists (
    select 1 from auth.sessions s
    where s.id = p_session_id and s.user_id = p_user_id and s.created_at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  perform public.login_event_insert(p_user_id, p_session_id, public.admin_safe_inet(p_ip), left(p_user_agent, 400));
end
$fn$;
revoke all on function public.login_event_record_for(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.login_event_record_for(uuid, uuid, text, text) to service_role;

revoke execute on function public.login_event_record(text, text) from public, anon, authenticated;
