-- Align RLS with the app's role rules (lib/auth/permissions.ts canChangeMemberRole,
-- lib/workspace/actions.ts createInviteAction). RLS stays the primary control.

-- 1. Only an owner may invite a manager; managers may invite chef/cook only.
--    (workspace_invites_role_check already rules out 'owner'.)
drop policy if exists workspace_invites_insert_manager on public.workspace_invites;
create policy workspace_invites_insert_manager on public.workspace_invites
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'owner')
    or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
  );

-- 2. Nobody may promote a member to owner through PostgREST. Owners can still
--    demote other owners and set manager/chef/cook. `role` is the only column
--    authenticated may update, so blocking a new role of 'owner' blocks only promotion.
drop policy if exists workspace_members_update_manager on public.workspace_members;
create policy workspace_members_update_manager on public.workspace_members
  for update to authenticated
  using (
    user_id <> (select auth.uid()) and (
      public.is_member(workspace_id, 'owner')
      or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
    )
  )
  with check (
    user_id <> (select auth.uid()) and role <> 'owner' and (
      public.is_member(workspace_id, 'owner')
      or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
    )
  );
