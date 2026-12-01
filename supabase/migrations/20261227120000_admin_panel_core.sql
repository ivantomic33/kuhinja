-- Admin panel core: app_admins, invites, audit log, app_settings, suspensions, notes, banners, Auth hooks.
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Admin panel core: app_admins, invites, append-only audit log,
-- app_settings, suspensions, notes, banners, Auth hooks, helpers.
-- Every function: SECURITY DEFINER (when it bypasses RLS), search_path = ''
-- and fully qualified names. Re-runnable (if not exists / or replace).
-- =====================================================================

-- ---------------------------------------------------------------------
-- app_admins
-- ---------------------------------------------------------------------
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'support', 'reader')),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now()
);

create or replace function public.app_admin_rank(p_role text)
returns integer
language sql
immutable
set search_path = ''
as $fn$
  select case p_role when 'owner' then 3 when 'support' then 2 when 'reader' then 1 else 0 end
$fn$;

-- ---------------------------------------------------------------------
-- account_suspensions (needed by the role helpers below)
-- ---------------------------------------------------------------------
create table if not exists public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) > 0),
  member_ids uuid[] not null default '{}',
  suspended_by uuid,
  suspended_at timestamptz not null default now(),
  lifted_at timestamptz,
  lifted_by uuid,
  lift_reason text
);
create unique index if not exists account_suspensions_one_active
  on public.account_suspensions (user_id) where lifted_at is null;
create index if not exists account_suspensions_member_ids_gin
  on public.account_suspensions using gin (member_ids) where lifted_at is null;

-- A user is suspended when their own account is suspended, when they were a
-- member at suspension time, or when they are a member of a workspace owned
-- by a suspended account.
create or replace function public.is_user_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select p_user_id is not null and exists (
    select 1
    from public.account_suspensions s
    where s.lifted_at is null
      and (
        s.user_id = p_user_id
        -- Workspace-level suspension never locks out an admin member (admins
        -- are never suspension targets and must keep /admin).
        or (p_user_id = any (s.member_ids)
            and not exists (select 1 from public.app_admins a where a.user_id = p_user_id))
        or (not exists (select 1 from public.app_admins a where a.user_id = p_user_id) and exists (
          select 1
          from public.workspace_members own
          join public.workspace_members mem on mem.workspace_id = own.workspace_id
          where own.user_id = s.user_id
            and own.role = 'owner'
            and mem.user_id = p_user_id
        ))
      )
  )
$fn$;

-- Role of the current user, or null. A suspended admin account has no role.
create or replace function public.app_admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select a.role
  from public.app_admins a
  where a.user_id = auth.uid()
    and not exists (
      select 1 from public.account_suspensions s
      where s.user_id = a.user_id and s.lifted_at is null
    )
$fn$;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select public.app_admin_role() is not null
$fn$;

create or replace function public.is_app_admin_role(p_min text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(public.app_admin_rank(public.app_admin_role()) >= public.app_admin_rank(p_min)
    and public.app_admin_rank(p_min) > 0, false)
$fn$;

-- JWT assurance helpers (claims are verified by PostgREST before they reach SQL).
create or replace function public.admin_jwt_is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$fn$;

-- Fresh step-up: a TOTP verification inside the last p_max_age_seconds.
create or replace function public.admin_jwt_fresh_mfa(p_max_age_seconds integer default 300)
returns boolean
language sql
stable
set search_path = ''
as $fn$
  select exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
    ) as e(item)
    where e.item ->> 'method' in ('totp', 'mfa/totp')
      and (e.item ->> 'timestamp') ~ '^[0-9]+$'
      and (e.item ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - p_max_age_seconds
  )
$fn$;

-- RLS helper: role at least p_min AND an aal2 session.
create or replace function public.admin_has(p_min text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select public.is_app_admin_role(p_min) and public.admin_jwt_is_aal2()
$fn$;

-- Guard used by every admin RPC. Raises 42501 with a machine-readable message.
create or replace function public.admin_require(p_min text, p_fresh boolean default false)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'ADMIN_UNAUTHORIZED' using errcode = '42501';
  end if;
  v_role := public.app_admin_role();
  if v_role is null or public.app_admin_rank(v_role) < public.app_admin_rank(p_min) then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;
  if not public.admin_jwt_is_aal2() then
    raise exception 'ADMIN_MFA_REQUIRED' using errcode = '42501';
  end if;
  if p_fresh and not public.admin_jwt_fresh_mfa(300) then
    raise exception 'ADMIN_STEP_UP_REQUIRED' using errcode = '42501';
  end if;
  return v_role;
end
$fn$;

-- Invariants: at least one owner; nobody changes or removes their own row.
create or replace function public.app_admins_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if new.user_id <> old.user_id then
      raise exception 'ADMIN_IMMUTABLE_USER' using errcode = '42501';
    end if;
  end if;
  if auth.uid() is not null and auth.uid() = old.user_id
     and (tg_op = 'DELETE' or new.role <> old.role) then
    raise exception 'ADMIN_SELF_ROLE_CHANGE' using errcode = '42501';
  end if;
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') then
    perform pg_advisory_xact_lock(hashtext('app_admins_owner_guard'));
    if not exists (
      select 1 from public.app_admins a
      where a.role = 'owner' and a.user_id <> old.user_id
    ) then
      raise exception 'ADMIN_LAST_OWNER' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$fn$;

drop trigger if exists app_admins_guard on public.app_admins;
create trigger app_admins_guard
  before update or delete on public.app_admins
  for each row execute function public.app_admins_guard();

alter table public.app_admins enable row level security;
alter table public.app_admins force row level security;
revoke all on table public.app_admins from public, anon, authenticated;
grant select on table public.app_admins to authenticated;
drop policy if exists app_admins_select_admin on public.app_admins;
create policy app_admins_select_admin on public.app_admins
  for select to authenticated
  using (public.admin_has('reader'));

-- ---------------------------------------------------------------------
-- admin_invites
-- ---------------------------------------------------------------------
create table if not exists public.admin_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  role text not null check (role in ('support', 'reader')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  invited_by uuid,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid,
  revoked_at timestamptz,
  revoked_by uuid
);
create unique index if not exists admin_invites_one_pending_per_email
  on public.admin_invites (email) where accepted_at is null and revoked_at is null;
alter table public.admin_invites enable row level security;
alter table public.admin_invites force row level security;
revoke all on table public.admin_invites from public, anon, authenticated;
grant select on table public.admin_invites to authenticated;
drop policy if exists admin_invites_select_owner on public.admin_invites;
create policy admin_invites_select_owner on public.admin_invites
  for select to authenticated
  using (public.admin_has('owner'));

-- ---------------------------------------------------------------------
-- admin_audit_log (append-only)
-- No foreign keys on purpose: user deletion must never rewrite history.
-- ---------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null,
  actor_role text,
  action text not null check (char_length(action) between 1 and 64),
  summary text not null check (char_length(summary) between 1 and 300),
  target_type text,
  target_id text,
  target_label text,
  reason text not null check (char_length(btrim(reason)) > 0 and char_length(reason) <= 1000),
  ip inet,
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  metadata jsonb not null default '{}'::jsonb,
  dangerous boolean not null default false
);
create index if not exists admin_audit_log_occurred_at_idx on public.admin_audit_log (occurred_at desc);
create index if not exists admin_audit_log_actor_idx on public.admin_audit_log (actor_id, occurred_at desc);
create index if not exists admin_audit_log_action_idx on public.admin_audit_log (action, occurred_at desc);

create or replace function public.admin_audit_log_immutable()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  raise exception 'admin_audit_log is append-only' using errcode = '42501';
end
$fn$;

drop trigger if exists admin_audit_log_no_update on public.admin_audit_log;
create trigger admin_audit_log_no_update
  before update or delete on public.admin_audit_log
  for each row execute function public.admin_audit_log_immutable();
drop trigger if exists admin_audit_log_no_truncate on public.admin_audit_log;
create trigger admin_audit_log_no_truncate
  before truncate on public.admin_audit_log
  for each statement execute function public.admin_audit_log_immutable();

alter table public.admin_audit_log enable row level security;
alter table public.admin_audit_log force row level security;
revoke all on table public.admin_audit_log from public, anon, authenticated, service_role;
grant select on table public.admin_audit_log to authenticated;
drop policy if exists admin_audit_log_select_support on public.admin_audit_log;
create policy admin_audit_log_select_support on public.admin_audit_log
  for select to authenticated
  using (public.admin_has('support'));

create or replace function public.admin_safe_inet(p_ip text)
returns inet
language plpgsql
immutable
set search_path = ''
as $fn$
begin
  if p_ip is null or btrim(p_ip) = '' then
    return null;
  end if;
  return btrim(split_part(p_ip, ',', 1))::inet;
exception when others then
  return null;
end
$fn$;

create or replace function public.admin_actor_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(
    nullif(btrim((select p.full_name from public.profiles p where p.id = p_user_id)), ''),
    (select u.email from auth.users u where u.id = p_user_id),
    'Admin'
  )
$fn$;

-- Internal writer for admin actions. Actor always comes from auth.uid().
create or replace function public.admin_audit_write(
  p_action text,
  p_summary text,
  p_reason text,
  p_target_type text default null,
  p_target_id text default null,
  p_target_label text default null,
  p_ip text default null,
  p_user_agent text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_dangerous boolean default false
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id bigint;
  v_role text := public.app_admin_role();
begin
  if auth.uid() is null or v_role is null then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  insert into public.admin_audit_log (
    actor_id, actor_name, actor_role, action, summary, target_type, target_id,
    target_label, reason, ip, user_agent, metadata, dangerous
  ) values (
    auth.uid(), public.admin_actor_name(auth.uid()), v_role, p_action, left(p_summary, 300),
    p_target_type, p_target_id, left(p_target_label, 200), btrim(p_reason),
    public.admin_safe_inet(p_ip), left(p_user_agent, 400), coalesce(p_metadata, '{}'::jsonb),
    coalesce(p_dangerous, false)
  )
  returning id into v_id;
  return v_id;
end
$fn$;

-- Narrow system writer (migrations, on-read repairs). Not callable by clients.
create or replace function public.admin_audit_system(
  p_action text,
  p_summary text,
  p_reason text,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint
language sql
security definer
set search_path = ''
as $fn$
  insert into public.admin_audit_log (actor_id, actor_name, actor_role, action, summary, reason, metadata)
  values (null, 'Sistem', null, p_action, left(p_summary, 300), p_reason, coalesce(p_metadata, '{}'::jsonb))
  returning id
$fn$;

-- Admin-facing logger for actions executed outside SQL (Auth mailer calls).
create or replace function public.admin_log_action(
  p_action text,
  p_target_user uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_label text;
  v_summary text;
begin
  perform public.admin_require('support');
  if p_action not in ('user.password_reset', 'user.resend_confirmation') then
    raise exception 'ADMIN_UNKNOWN_ACTION' using errcode = '22023';
  end if;
  select public.admin_actor_name(p_target_user) into v_label;
  v_summary := case p_action
    when 'user.password_reset' then 'Poslao link za reset lozinke · ' || v_label
    else 'Ponovo poslao potvrdu · ' || v_label
  end;
  return public.admin_audit_write(p_action, v_summary, p_reason, 'user', p_target_user::text,
    v_label, p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

-- ---------------------------------------------------------------------
-- app_settings (singleton)
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  login_enabled boolean not null default true,
  signup_enabled boolean not null default true,
  email_confirmation_required boolean not null default true,
  email_confirmation_resume_at timestamptz,
  maintenance_enabled boolean not null default false,
  maintenance_title text not null default '' check (char_length(maintenance_title) <= 80),
  maintenance_message text not null default '' check (char_length(maintenance_message) <= 240),
  maintenance_eta timestamptz,
  maintenance_auto_off_at timestamptz,
  maintenance_last_on_at timestamptz,
  maintenance_last_off_at timestamptz,
  maintenance_last_by text,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint app_settings_confirmation_temporary check (
    email_confirmation_required or email_confirmation_resume_at is not null
  )
);
insert into public.app_settings (id) values (true) on conflict (id) do nothing;

alter table public.app_settings enable row level security;
alter table public.app_settings force row level security;
revoke all on table public.app_settings from public, anon, authenticated;
grant select on table public.app_settings to authenticated;
drop policy if exists app_settings_select_admin on public.app_settings;
create policy app_settings_select_admin on public.app_settings
  for select to authenticated
  using (public.admin_has('reader'));

-- Expiry on read: confirmation turns itself back on, maintenance switches off.
create or replace function public.app_settings_repair()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_count integer;
begin
  update public.app_settings
  set email_confirmation_required = true,
      email_confirmation_resume_at = null,
      updated_at = now(),
      updated_by = null
  where id
    and not email_confirmation_required
    and email_confirmation_resume_at <= now();
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform public.admin_audit_system('settings.confirmation_auto_on',
      'Potvrda emaila se sama uključila', 'Automatsko uključivanje posle isteka');
  end if;

  update public.app_settings
  set maintenance_enabled = false,
      maintenance_last_off_at = now(),
      updated_at = now(),
      updated_by = null
  where id
    and maintenance_enabled
    and maintenance_auto_off_at <= now();
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform public.admin_audit_system('settings.maintenance_auto_off',
      'Održavanje se samo isključilo', 'Automatsko isključivanje posle isteka');
  end if;
end
$fn$;

-- Flags needed by login/register/middleware. Contains no personal data.
create or replace function public.app_public_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  s public.app_settings;
begin
  perform public.app_settings_repair();
  select * into s from public.app_settings where id;
  if not found then
    return jsonb_build_object('login_enabled', true, 'signup_enabled', true,
      'email_confirmation_required', true,
      'maintenance', jsonb_build_object('enabled', false));
  end if;
  return jsonb_build_object(
    'login_enabled', s.login_enabled,
    'signup_enabled', s.signup_enabled,
    'email_confirmation_required', s.email_confirmation_required,
    'email_confirmation_resume_at', s.email_confirmation_resume_at,
    'maintenance', jsonb_build_object(
      'enabled', s.maintenance_enabled,
      'title', s.maintenance_title,
      'message', s.maintenance_message,
      'eta', s.maintenance_eta
    )
  );
end
$fn$;

-- ---------------------------------------------------------------------
-- admin_notes (append-only for v1)
-- ---------------------------------------------------------------------
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  account_user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  author_id uuid,
  author_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_notes_account_idx on public.admin_notes (account_user_id, created_at desc);
alter table public.admin_notes enable row level security;
alter table public.admin_notes force row level security;
revoke all on table public.admin_notes from public, anon, authenticated;
grant select on table public.admin_notes to authenticated;
drop policy if exists admin_notes_select_support on public.admin_notes;
create policy admin_notes_select_support on public.admin_notes
  for select to authenticated
  using (public.admin_has('support'));

alter table public.account_suspensions enable row level security;
alter table public.account_suspensions force row level security;
revoke all on table public.account_suspensions from public, anon, authenticated;
grant select on table public.account_suspensions to authenticated;
drop policy if exists account_suspensions_select_support on public.account_suspensions;
create policy account_suspensions_select_support on public.account_suspensions
  for select to authenticated
  using (public.admin_has('support'));

-- ---------------------------------------------------------------------
-- admin_banners
-- ---------------------------------------------------------------------
create table if not exists public.admin_banners (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(btrim(body)) between 1 and 160),
  kind text not null check (kind in ('info', 'novo', 'upozorenje')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  target_plans text[] not null,
  -- Internal relative paths only (no open redirect).
  link_url text check (
    link_url is null
    or (link_url ~ '^/[A-Za-z0-9/_.~%?=&-]*$' and link_url !~ '^//' and char_length(link_url) <= 200)
  ),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'ended')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_banners_window check (ends_at > starts_at),
  constraint admin_banners_plans check (
    cardinality(target_plans) > 0
    and target_plans <@ array['free', 'starter', 'pro', 'team', 'business']::text[]
  )
);
create index if not exists admin_banners_live_idx on public.admin_banners (starts_at, ends_at) where status = 'scheduled';
alter table public.admin_banners enable row level security;
alter table public.admin_banners force row level security;
revoke all on table public.admin_banners from public, anon, authenticated;
grant select on table public.admin_banners to authenticated;
drop policy if exists admin_banners_select_owner on public.admin_banners;
create policy admin_banners_select_owner on public.admin_banners
  for select to authenticated
  using (public.admin_has('owner'));

-- Per-user banner dismissal (§18 Q5 default: yes; needs confirmation).
-- Hides a banner for that user only; the banner itself stays for others.
create table if not exists public.admin_banner_dismissals (
  banner_id uuid not null references public.admin_banners(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (user_id, banner_id)
);
alter table public.admin_banner_dismissals enable row level security;
alter table public.admin_banner_dismissals force row level security;
revoke all on table public.admin_banner_dismissals from public, anon, authenticated, service_role;

create or replace function public.dismiss_admin_banner(p_banner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'ADMIN_UNAUTHORIZED' using errcode = '42501';
  end if;
  insert into public.admin_banner_dismissals (banner_id, user_id)
  select b.id, auth.uid() from public.admin_banners b where b.id = p_banner
  on conflict do nothing;
end
$fn$;
revoke all on function public.dismiss_admin_banner(uuid) from public, anon;
grant execute on function public.dismiss_admin_banner(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Per-request gate for the kitchen app (maintenance, suspension, banners).
-- p_plan only filters which banners are returned; banners are not secret.
-- ---------------------------------------------------------------------
create or replace function public.app_request_gate(p_plan text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_settings jsonb;
  v_banners jsonb := '[]'::jsonb;
begin
  v_settings := public.app_public_settings();
  if p_plan is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'body', b.body, 'kind', b.kind, 'link', b.link_url, 'ends_at', b.ends_at
    ) order by b.starts_at desc), '[]'::jsonb)
    into v_banners
    from (
      select * from public.admin_banners b
      where b.status = 'scheduled'
        and b.starts_at <= now()
        and b.ends_at > now()
        and p_plan = any (b.target_plans)
        and not exists (select 1 from public.admin_banner_dismissals d
                        where d.banner_id = b.id and d.user_id = v_uid)
      order by b.starts_at desc
      limit 3
    ) b;
  end if;
  return jsonb_build_object(
    'maintenance', coalesce((v_settings #>> '{maintenance,enabled}')::boolean, false),
    'login_enabled', coalesce((v_settings ->> 'login_enabled')::boolean, true),
    'is_admin', v_uid is not null and public.is_app_admin(),
    'suspended', v_uid is not null and public.is_user_suspended(v_uid),
    'banners', v_banners
  );
end
$fn$;

-- ---------------------------------------------------------------------
-- Supabase Auth hooks (enable in Dashboard -> Authentication -> Hooks).
-- ---------------------------------------------------------------------
-- before-user-created: closed registration. Pending workspace invites keep
-- working, so "pozivi u tim rade normalno".
create or replace function public.auth_hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_email text := lower(btrim(coalesce(event #>> '{user,email}', '')));
begin
  if coalesce((select s.signup_enabled from public.app_settings s where s.id), true) then
    return '{}'::jsonb;
  end if;
  if v_email <> '' and exists (
    select 1 from public.workspace_invites wi
    where wi.email = v_email and wi.accepted_at is null and wi.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'Registracija je trenutno zatvorena'));
end
$fn$;

-- custom-access-token: suspended users get no token (sign-in and refresh);
-- with sign-in disabled only NEW sign-ins of non-admins fail, refreshes of
-- existing sessions keep working (binding decision §0.3 #6).
create or replace function public.auth_hook_custom_access_token(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_user uuid;
  v_method text := coalesce(event ->> 'authentication_method', '');
  v_is_admin boolean;
begin
  begin
    v_user := (event ->> 'user_id')::uuid;
  exception when others then
    return jsonb_build_object('claims', event -> 'claims');
  end;
  -- M4: any unexpected error here must not lock every user (admins too) out
  -- of sign-in and refresh. Fail open to the original claims and log it; the
  -- app layer (login action, callback, gate) still blocks suspended users.
  begin
    v_is_admin := exists (select 1 from public.app_admins a where a.user_id = v_user);
    if public.is_user_suspended(v_user) then
      return jsonb_build_object('error', jsonb_build_object(
        'http_code', 403, 'message', 'Nalog je suspendovan'));
    end if;
    if not v_is_admin
       and v_method not in ('token_refresh', 'totp', 'mfa/totp')
       and not coalesce((select s.login_enabled from public.app_settings s where s.id), true) then
      return jsonb_build_object('error', jsonb_build_object(
        'http_code', 403, 'message', 'Prijava je trenutno isključena'));
    end if;
  exception when others then
    raise warning 'auth_hook_custom_access_token failed open: % (%)', sqlerrm, sqlstate;
  end;
  return jsonb_build_object('claims', event -> 'claims');
end
$fn$;

-- ---------------------------------------------------------------------
-- Grants for helpers / hooks
-- ---------------------------------------------------------------------
revoke all on function public.app_admin_rank(text) from public, anon;
grant execute on function public.app_admin_rank(text) to authenticated;
revoke all on function public.is_user_suspended(uuid) from public, anon, authenticated, service_role;
revoke all on function public.app_admin_role() from public, anon;
grant execute on function public.app_admin_role() to authenticated;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;
revoke all on function public.is_app_admin_role(text) from public, anon;
grant execute on function public.is_app_admin_role(text) to authenticated;
revoke all on function public.admin_jwt_is_aal2() from public, anon;
grant execute on function public.admin_jwt_is_aal2() to authenticated;
revoke all on function public.admin_jwt_fresh_mfa(integer) from public, anon;
grant execute on function public.admin_jwt_fresh_mfa(integer) to authenticated;
revoke all on function public.admin_has(text) from public, anon;
grant execute on function public.admin_has(text) to authenticated;
revoke all on function public.admin_require(text, boolean) from public, anon, authenticated;
revoke all on function public.app_admins_guard() from public, anon, authenticated;
revoke all on function public.admin_audit_log_immutable() from public, anon, authenticated;
revoke all on function public.admin_safe_inet(text) from public, anon, authenticated;
revoke all on function public.admin_actor_name(uuid) from public, anon, authenticated;
revoke all on function public.admin_audit_write(text, text, text, text, text, text, text, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.admin_audit_system(text, text, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.admin_log_action(text, uuid, text, text, text) from public, anon;
grant execute on function public.admin_log_action(text, uuid, text, text, text) to authenticated;
revoke all on function public.app_settings_repair() from public, anon, authenticated;
revoke all on function public.app_public_settings() from public;
grant execute on function public.app_public_settings() to anon, authenticated, service_role;
revoke all on function public.app_request_gate(text) from public, anon;
grant execute on function public.app_request_gate(text) to authenticated;
revoke all on function public.auth_hook_before_user_created(jsonb) from public, anon, authenticated;
revoke all on function public.auth_hook_custom_access_token(jsonb) from public, anon, authenticated;
do $grant$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    execute 'grant usage on schema public to supabase_auth_admin';
    execute 'grant execute on function public.auth_hook_before_user_created(jsonb) to supabase_auth_admin';
    execute 'grant execute on function public.auth_hook_custom_access_token(jsonb) to supabase_auth_admin';
  end if;
end
$grant$;

$migration_sql$;
end
$apply_migration$;
