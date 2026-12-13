-- Update 2.1 group 14b (O4): owner/manager emails for the reservation mail in
-- one query instead of one auth.admin.getUserById call per member.
-- Same set as lib/floor/reservation-email.ts had: owner + manager, at most 5
-- members. Reads auth.users, so service_role only.
create or replace function public.workspace_owner_emails(p_workspace_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct m.email), '{}')
  from (
    select u.email
    from public.workspace_members wm
    join auth.users u on u.id = wm.user_id
    where wm.workspace_id = p_workspace_id
      and wm.role in ('owner', 'manager')
    order by wm.role = 'owner' desc, wm.user_id
    limit 5
  ) m
  where m.email is not null and m.email <> '';
$$;
revoke all on function public.workspace_owner_emails(uuid) from public, anon, authenticated;
grant execute on function public.workspace_owner_emails(uuid) to service_role;
