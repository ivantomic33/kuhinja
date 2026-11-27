alter table public.workspace_members drop constraint workspace_members_role_check;
alter table public.workspace_members add constraint workspace_members_role_check
  check (role in ('owner', 'manager', 'chef', 'cook', 'viewer'));
alter table public.workspace_invites drop constraint workspace_invites_role_check;
alter table public.workspace_invites add constraint workspace_invites_role_check
  check (role in ('manager', 'chef', 'cook', 'viewer'));

create or replace function public.is_member(p_workspace_id uuid, p_min_role text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_min_role in ('viewer', 'cook', 'chef', 'manager', 'owner'), false)
    and exists (
      select from public.workspace_members wm
      where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
        and public.workspace_role_rank(wm.role) >= public.workspace_role_rank(p_min_role)
    )
$$;

alter policy workspaces_select_member on public.workspaces
  using (public.is_member(id, 'viewer'));
alter policy venues_select_member on public.venues
  using (public.is_member(workspace_id, 'viewer'));
alter policy ingredients_select_member on public.ingredients
  using (public.is_member(workspace_id, 'viewer'));
alter policy recipes_select_member on public.recipes
  using (public.is_member(workspace_id, 'viewer'));
alter policy recipe_items_select_member on public.recipe_items
  using (public.is_member(workspace_id, 'viewer'));
alter policy ingredient_price_history_select_member on public.ingredient_price_history
  using (public.is_member(workspace_id, 'viewer') and public.workspace_has_feature(workspace_id, 'priceHistory'));
alter policy supplier_prices_select_member on public.supplier_prices
  using (public.is_member(workspace_id, 'viewer'));
alter policy suppliers_select_cook on public.suppliers
  using (public.is_member(workspace_id, 'viewer'));
alter policy checklist_templates_select_member on public.checklist_templates
  using (public.is_member(workspace_id, 'viewer'));
alter policy ingredient_allergens_select_member on public.ingredient_allergens
  using (exists (
    select from public.ingredients i where i.id = ingredient_id
      and public.is_member(i.workspace_id, 'viewer')
      and public.workspace_has_feature(i.workspace_id, 'allergens')
  ));

alter policy checklist_runs_insert_cook on public.checklist_runs with check (
  public.is_member(workspace_id, 'cook') and user_id = auth.uid()
  and (template_id is null or exists (
    select from public.checklist_templates t
    where t.id = template_id and t.workspace_id = checklist_runs.workspace_id
      and t.venue_id = checklist_runs.venue_id
  ))
);
alter policy checklist_runs_update_cook on public.checklist_runs with check (
  public.is_member(workspace_id, 'cook')
  and (user_id = auth.uid() or public.is_member(workspace_id, 'chef'))
  and (template_id is null or exists (
    select from public.checklist_templates t
    where t.id = template_id and t.workspace_id = checklist_runs.workspace_id
      and t.venue_id = checklist_runs.venue_id
  ))
);

alter policy recipe_items_insert_chef on public.recipe_items with check (
  public.is_member(workspace_id, 'chef')
  and exists (select from public.recipes r where r.id = recipe_id and r.workspace_id = recipe_items.workspace_id)
  and exists (select from public.ingredients i where i.id = ingredient_id and i.workspace_id = recipe_items.workspace_id)
);
alter policy recipe_items_update_chef on public.recipe_items with check (
  public.is_member(workspace_id, 'chef')
  and exists (select from public.recipes r where r.id = recipe_id and r.workspace_id = recipe_items.workspace_id)
  and exists (select from public.ingredients i where i.id = ingredient_id and i.workspace_id = recipe_items.workspace_id)
);

-- Keep a live shared workspace owned, while permitting auth-user cascades for personal workspaces.
create or replace function public.workspace_members_guard_last_owner()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.role <> 'owner' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' then return new; end if;

  perform from public.workspaces w where w.id = old.workspace_id for update;
  if found and not exists (
    select from public.workspace_members wm
    where wm.workspace_id = old.workspace_id and wm.user_id <> old.user_id and wm.role = 'owner'
  ) then
    if tg_op <> 'DELETE' or exists (select from auth.users u where u.id = old.user_id)
       or exists (
         select from public.workspace_members wm
         where wm.workspace_id = old.workspace_id and wm.user_id <> old.user_id
       ) then
      raise exception 'LAST_OWNER';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

-- Signup and verified invitation acceptance provision memberships.
revoke insert, update on public.workspace_members from authenticated;
grant update (role) on public.workspace_members to authenticated;
drop policy workspace_members_insert_manager on public.workspace_members;

alter policy workspace_members_select_own on public.workspace_members
  using (user_id = auth.uid() or public.is_member(workspace_id, 'manager'));
alter policy workspace_members_update_manager on public.workspace_members using (
  user_id <> auth.uid()
  and (public.is_member(workspace_id, 'owner')
    or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook', 'viewer')))
) with check (
  role <> 'owner'
  and (public.is_member(workspace_id, 'owner')
    or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook', 'viewer')))
);
alter policy workspace_members_delete_manager on public.workspace_members using (
  user_id = auth.uid() or public.is_member(workspace_id, 'owner')
  or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook', 'viewer'))
);

revoke insert, update on public.workspace_invites from authenticated;
drop policy workspace_invites_insert_manager on public.workspace_invites;
drop policy workspace_invites_update_manager on public.workspace_invites;

alter table public.workspace_invites rename to invitations;

create view public.workspace_invites with (security_invoker = true) as
select * from public.invitations;
revoke all on public.workspace_invites from public, anon, authenticated;
grant select, delete on public.workspace_invites to authenticated;

create function public.workspace_team_capacity(p_workspace_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case billing.plan
      when 'starter' then 3
      when 'pro' then 10
      when 'advanced' then 10
      else 1 end
    from public.workspace_members wm
    left join lateral public.billing_entitlement_row(wm.user_id) billing on true
    where wm.workspace_id = p_workspace_id and wm.role = 'owner'
    order by wm.created_at, wm.user_id
    limit 1
  ), 1)
$$;
revoke all on function public.workspace_team_capacity(uuid) from public, anon, authenticated;

create function public.get_workspace_team_capacity(p_workspace_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select public.workspace_team_capacity(p_workspace_id)
  where public.is_member(p_workspace_id, 'viewer')
$$;
revoke all on function public.get_workspace_team_capacity(uuid) from public, anon;
grant execute on function public.get_workspace_team_capacity(uuid) to authenticated;

create or replace function public.workspace_member_seat_count(p_workspace_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select (select count(*) from public.workspace_members where workspace_id = p_workspace_id)
         + (select count(*) from public.workspace_invites where workspace_id = p_workspace_id
              and accepted_at is null and expires_at > now())
  where public.is_member(p_workspace_id, 'viewer')
$$;

create function public.create_workspace_invite(
  p_workspace_id uuid, p_email text, p_role text, p_token_hash text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_email text := lower(btrim(p_email));
begin
  if not public.is_member(p_workspace_id, 'manager')
     or (p_role = 'manager' and not public.is_member(p_workspace_id, 'owner')) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('manager', 'chef', 'cook', 'viewer')
     or v_email is null or length(v_email) > 320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
     or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'INVITE_INVALID' using errcode = '22023';
  end if;

  perform from public.workspaces w where w.id = p_workspace_id for update;
  if exists (
    select from public.workspace_invites i
    where i.workspace_id = p_workspace_id and i.email = v_email
      and i.accepted_at is null and i.expires_at > now()
  ) then
    raise exception 'INVITE_PENDING';
  end if;
  if public.workspace_member_seat_count(p_workspace_id) >= public.workspace_team_capacity(p_workspace_id) then
    raise exception 'MEMBER_LIMIT';
  end if;

  insert into public.workspace_invites (workspace_id, email, role, token_hash, expires_at)
  values (p_workspace_id, v_email, p_role, p_token_hash, now() + interval '7 days')
  returning id into v_id;
  return v_id;
end
$$;
revoke all on function public.create_workspace_invite(uuid, text, text, text) from public, anon;
grant execute on function public.create_workspace_invite(uuid, text, text, text) to authenticated;

create or replace function public.lookup_workspace_invite(p_token_hash text)
returns table (id uuid, workspace_id uuid, email text, role text, expires_at timestamptz, accepted_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.workspace_id, i.email, i.role, i.expires_at, i.accepted_at
  from public.workspace_invites i
  join auth.users u on u.id = auth.uid() and lower(btrim(u.email)) = i.email
  where i.token_hash = p_token_hash
$$;

create or replace function public.accept_workspace_invite(p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_invite public.workspace_invites;
begin
  if v_user is null then raise exception 'Access denied' using errcode = '42501'; end if;
  select i.workspace_id into v_workspace from public.workspace_invites i where i.token_hash = p_token_hash;
  if not found then raise exception 'INVITE_INVALID'; end if;
  perform from public.workspaces w where w.id = v_workspace for update;

  select i.* into v_invite from public.workspace_invites i
  where i.token_hash = p_token_hash and i.accepted_at is null and i.expires_at > now()
  for update;
  if not found then raise exception 'INVITE_INVALID'; end if;
  if not exists (
    select from auth.users u where u.id = v_user and lower(btrim(u.email)) = v_invite.email
  ) then
    raise exception 'INVITE_EMAIL_MISMATCH';
  end if;
  if exists (
    select from public.workspace_members wm where wm.workspace_id = v_workspace and wm.user_id = v_user
  ) then
    raise exception 'ALREADY_MEMBER';
  end if;
  if (select count(*) from public.workspace_members wm where wm.workspace_id = v_workspace)
       >= public.workspace_team_capacity(v_workspace) then
    raise exception 'MEMBER_LIMIT';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace, v_user, v_invite.role);
  update public.workspace_invites set accepted_at = now(), accepted_by = v_user where id = v_invite.id;
  return v_workspace;
end
$$;

-- Expose the member list to read-only workspace members.
create or replace function public.list_workspace_members(p_workspace_id uuid)
returns table (workspace_id uuid, user_id uuid, role text, created_at timestamptz, full_name text, email text)
language sql stable security definer set search_path = ''
as $$
  select wm.workspace_id, wm.user_id, wm.role, wm.created_at, coalesce(p.full_name, ''),
    case when public.is_member(p_workspace_id, 'manager') or wm.user_id = auth.uid() then coalesce(u.email, '') else '' end
  from public.workspace_members wm
  left join public.profiles p on p.id = wm.user_id
  left join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id and public.is_member(p_workspace_id, 'viewer')
  order by public.workspace_role_rank(wm.role) desc, wm.created_at, wm.user_id
$$;
