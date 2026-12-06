-- Enforce MFA inside SECURITY DEFINER entry points, which bypass table RLS.
-- Preserve login-time consent, login_event_record, admin_me and public token flows.
-- Replacing definitions keeps their existing EXECUTE grants and public signatures.

create or replace function public.is_member(p_workspace_id uuid, p_min_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_workspace_id is null then false
    when p_min_role is null or p_min_role not in ('cook', 'chef', 'manager', 'owner') then false
    when auth.uid() is null or not public.mfa_satisfied() then false
    else exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = p_workspace_id
        and wm.user_id = auth.uid()
        and public.workspace_role_rank(wm.role) >= public.workspace_role_rank(p_min_role)
    )
  end;
$$;

create or replace function public.schedule_scope(p_location uuid, p_initialize boolean)
returns table (location_id uuid, account_id uuid, name text, plan_rank integer, member_id uuid)
language plpgsql set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  viewer_rank integer := public.schedule_rank(viewer);
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if viewer is null then return; end if;

  if viewer_rank >= 1 then
    if p_location is null or viewer_rank < 4 then
      return query select l.id, l.owner_id, l.name, viewer_rank, null::uuid
        from public.schedule_locations l
        where l.owner_id = viewer and l.is_default and (
          p_location = l.id or (p_location is null and exists (
            select from public.schedule_employees e where e.location_id = l.id and e.active
          ))
        );
    else
      return query select l.id, l.owner_id, l.name, viewer_rank, null::uuid
        from public.schedule_locations l where l.id = p_location and l.owner_id = viewer;
    end if;
    if found then return; end if;
  end if;

  -- Employee access uses the plan of the location they belong to.
  return query select l.id, l.owner_id, l.name, public.schedule_rank(l.owner_id), e.id
    from public.schedule_employees e
    join public.schedule_locations l on l.id = e.location_id
    where e.user_id = viewer and e.active and l.owner_id <> viewer
      and (p_location is null or l.id = p_location)
      and public.schedule_rank(l.owner_id) >= case when l.is_default then 3 else 4 end
    order by e.created_at, e.id limit 1;
  if found or viewer_rank < 1 then return; end if;

  if p_location is not null then
    if viewer_rank < 4 and exists (
      select from public.schedule_locations l where l.id = p_location and l.owner_id = viewer
    ) then
      return query select l.id, l.owner_id, l.name, viewer_rank, null::uuid
        from public.schedule_locations l where l.owner_id = viewer and l.is_default;
    end if;
    return;
  end if;

  if p_initialize then
    insert into public.schedule_locations (owner_id, name, is_default)
    values (viewer, coalesce((select left(trim(v.name),120) from public.venues v where v.owner_id = viewer
      order by v.created_at, v.id limit 1), 'Lokal'), true)
    on conflict (owner_id) where is_default do nothing;
  end if;
  return query select l.id, l.owner_id, l.name, viewer_rank, null::uuid
    from public.schedule_locations l where l.owner_id = viewer and l.is_default;
end;
$$;

create or replace function public.schedule_report(p_location uuid,p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  scope record;
  month_start date := date_trunc('month',p_month)::date;
  next_month date := (month_start + interval '1 month')::date;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  select l.id, l.owner_id into scope from public.schedule_locations l
    where l.id=p_location and l.owner_id=auth.uid() and public.schedule_rank(l.owner_id)=4;
  if not found or p_month is null or not isfinite(p_month) then
    raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501';
  end if;
  return jsonb_build_object('employees',(select coalesce(jsonb_agg(
    jsonb_build_object('id',e.id,'full_name',e.full_name,'role',e.role,'hourly_rate_rsd',e.hourly_rate_rsd)
      order by e.created_at,e.id),'[]'::jsonb) from public.schedule_employees e
    where e.location_id=p_location and (e.active or exists (
      select from public.schedule_assignments a where a.location_id=p_location and a.employee_id=e.id
        and a.date >= month_start and a.date < next_month
    ))),'assignments',public.schedule_shifts(p_location,month_start,next_month,null));
end;
$$;

create or replace function public.schedule_location_access(p_location_id uuid, p_owner_only boolean)
returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select public.mfa_satisfied() and (
    exists (select from public.schedule_locations l where l.id = p_location_id and l.owner_id = auth.uid())
    or (not p_owner_only and exists (
      select from public.schedule_employees e
      where e.location_id = p_location_id and e.user_id = auth.uid() and e.active
    ))
  )
$fn$;

create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_user_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  insert into public.workspaces (name, created_by)
  values (trim(p_name), v_user_id)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

create or replace function public.lookup_workspace_invite(p_token_hash text)
returns table (
  id uuid,
  workspace_id uuid,
  email text,
  role text,
  expires_at timestamptz,
  accepted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_token_hash is null or length(p_token_hash) < 32 then
    return;
  end if;

  return query
  select i.id, i.workspace_id, i.email, i.role, i.expires_at, i.accepted_at
  from public.workspace_invites i
  where i.token_hash = p_token_hash
  limit 1;
end;
$$;

create or replace function public.accept_workspace_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_invite public.workspace_invites%rowtype;
  v_limit integer;
  v_seats integer;
  v_workspace_id uuid;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select i.workspace_id into v_workspace_id
  from public.workspace_invites i
  where i.token_hash = p_token_hash;

  perform from public.workspaces w where w.id = v_workspace_id for update;

  select * into v_invite
  from public.workspace_invites i
  where i.token_hash = p_token_hash and i.workspace_id = v_workspace_id
  for update;

  if not found
     or v_invite.accepted_at is not null
     or v_invite.expires_at <= now() then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  if lower(trim(v_invite.email)) is distinct from v_email then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_invite.workspace_id and wm.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  v_limit := coalesce(tenant_private.workspace_member_limit(v_invite.workspace_id), 1);

  -- The pending invitation already occupies the seat being converted to membership.
  v_seats := tenant_private.workspace_member_seat_count(v_invite.workspace_id);
  if v_seats > v_limit then
    raise exception 'MEMBER_LIMIT' using errcode = 'P0001';
  end if;

  update public.workspace_invites
  set accepted_at = now(), accepted_by = v_uid
  where id = v_invite.id
    and accepted_at is null
    and expires_at > now();

  if not found then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_uid, v_invite.role);

  return v_invite.workspace_id;
end;
$$;

create or replace function public.get_entitlements(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  entitlement record;
  effective text;
  pro_plus boolean;
  member_limit integer;
  has_paddle boolean;
  profile_customer text;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := case coalesce(entitlement.plan, 'free')
    when 'starter' then 'pro'
    when 'team' then 'business'
    when 'advanced' then 'business'
    else coalesce(entitlement.plan, 'free')
  end;
  pro_plus := effective in ('pro', 'business');
  member_limit := public.plan_member_limit(effective);
  has_paddle := (entitlement.subscription).paddle_subscription_id is not null;
  select paddle_customer_id into profile_customer from public.profiles where id = p_user_id;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', coalesce(
      (entitlement.subscription).paddle_customer_id,
      profile_customer
    ),
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free' and has_paddle,
      'schedule', pro_plus,
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', pro_plus,
      'stockAlerts', pro_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', pro_plus,
      'stockWriteOff', pro_plus,
      'stockRestock', pro_plus,
      'stockInventory', pro_plus,
      'teamMembers', pro_plus,
      'allergens', pro_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', pro_plus,
      'waste_log', pro_plus,
      'wasteExportCsv', pro_plus,
      'waste_export_csv', pro_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus,
      'reviewAlerts', pro_plus,
      'review_alerts', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 10 end,
      'ingredients', case when effective = 'free' then 25 end,
      'templates', case when effective = 'free' then 1 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case when effective = 'free' then 15 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

create or replace function public.request_pilot_access()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_at timestamptz;
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.profiles
  set
    pilot_requested_at = coalesce(pilot_requested_at, now()),
    updated_at = now()
  where id = v_uid
  returning pilot_requested_at into v_at;

  return v_at;
end;
$$;

create or replace function public.support_ticket_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select public.mfa_satisfied() and auth.uid() is not null and not public.is_user_suspended(auth.uid())
$fn$;

create or replace function public.dismiss_admin_banner(p_banner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if auth.uid() is null then
    raise exception 'ADMIN_UNAUTHORIZED' using errcode = '42501';
  end if;
  insert into public.admin_banner_dismissals (banner_id, user_id)
  select b.id, auth.uid() from public.admin_banners b where b.id = p_banner
  on conflict do nothing;
end
$fn$;

create or replace function public.set_marketing_consent(p_version text, p_opt_in boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.mfa_satisfied() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_opt_in then
    if char_length(trim(coalesce(p_version, ''))) = 0 then
      raise exception 'version required' using errcode = '22023';
    end if;
    insert into public.legal_consents (user_id, document, version)
    values (v_uid, 'marketing', p_version)
    on conflict (user_id, document, version)
      do update set accepted_at = now(), withdrawn_at = null;
  else
    update public.legal_consents
    set withdrawn_at = now()
    where user_id = v_uid
      and document = 'marketing'
      and withdrawn_at is null;
  end if;
end;
$$;

-- Make failed Auth unbans retryable without re-suspending the account.
create or replace function public.admin_lift_suspension(
  p_user_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_members uuid[];
  v_free uuid[];
begin
  perform public.admin_require('support');
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  update public.account_suspensions
  set lifted_at = now(), lifted_by = auth.uid(), lift_reason = btrim(p_reason)
  where user_id = p_user_id and lifted_at is null
  returning member_ids into v_members;
  if v_members is null then
    -- Auth unbanning may have failed after SQL committed; retry the last lift.
    select s.member_ids into v_members
    from public.account_suspensions s
    where s.user_id = p_user_id and s.lifted_at is not null
    order by s.lifted_at desc, s.suspended_at desc
    limit 1;
  end if;
  if v_members is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(m), '{}') into v_free
  from unnest(v_members) m
  where not public.is_user_suspended(m);
  perform public.admin_audit_write('user.unsuspend', 'Ukinuo suspenziju · ' || public.admin_actor_name(p_user_id),
    p_reason, 'user', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('members', cardinality(v_free)), false);
  return v_free;
end
$fn$;

-- Include tables introduced after the original MFA policy migration.
do $do$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and c.relname <> 'legal_consents'
  loop
    execute format('drop policy if exists mfa_required on public.%I', r.relname);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated
         using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))',
      r.relname
    );
  end loop;
end
$do$;

