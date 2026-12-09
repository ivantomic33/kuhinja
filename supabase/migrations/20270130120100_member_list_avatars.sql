-- list_workspace_members: (1) fix "structure of query does not match function result
-- type" (auth.users.email is varchar, the function declared text, so every call failed
-- and the team list came back empty); (2) return profiles.avatar_version so team
-- screens can show members' photos (profiles RLS only lets a user read their own row).
-- The result shape changes, so the function is dropped and recreated.

drop function if exists public.list_workspace_members(uuid);

create function public.list_workspace_members(p_workspace_id uuid)
returns table (
  workspace_id uuid,
  user_id uuid,
  role text,
  created_at timestamptz,
  full_name text,
  email text,
  avatar_version bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    wm.workspace_id,
    wm.user_id,
    wm.role::text,
    wm.created_at,
    coalesce(p.full_name, '')::text as full_name,
    coalesce(u.email, '')::text as email,
    p.avatar_version::bigint
  from public.workspace_members wm
  left join public.profiles p on p.id = wm.user_id
  left join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by public.workspace_role_rank(wm.role) desc, wm.created_at, wm.user_id;
end;
$$;

revoke all on function public.list_workspace_members(uuid) from public, anon;
grant execute on function public.list_workspace_members(uuid) to authenticated;
