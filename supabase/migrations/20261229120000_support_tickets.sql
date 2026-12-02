-- User-owned support conversations. Staff identity is kept in the admin audit log.
do $apply_migration$
begin
  execute $migration_sql$
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 120),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists support_tickets_recent_idx
  on public.support_tickets (updated_at desc, id desc);
create index if not exists support_tickets_user_recent_idx
  on public.support_tickets (user_id, updated_at desc, id desc);

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  sender text not null check (sender in ('user', 'support')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz check (read_at is null or sender = 'support')
);

create index if not exists support_ticket_messages_thread_idx
  on public.support_ticket_messages (ticket_id, created_at, id);
create index if not exists support_ticket_messages_unread_idx
  on public.support_ticket_messages (ticket_id)
  where sender = 'support' and read_at is null;

create or replace function public.support_ticket_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null and not public.is_user_suspended(auth.uid())
$fn$;

alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
revoke all on table public.support_tickets, public.support_ticket_messages
  from public, anon, authenticated, service_role;
grant select on table public.support_tickets, public.support_ticket_messages to authenticated;

drop policy if exists support_tickets_read on public.support_tickets;
create policy support_tickets_read on public.support_tickets for select to authenticated
  using (
    ((select auth.uid()) = user_id and (select public.support_ticket_user_active()))
    or (select public.admin_has('support'))
  );

drop policy if exists support_ticket_messages_read on public.support_ticket_messages;
create policy support_ticket_messages_read on public.support_ticket_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id));

create or replace function public.support_ticket_create(p_subject text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_at timestamptz := clock_timestamp();
  v_subject text := regexp_replace(p_subject, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_body text := regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if not public.support_ticket_user_active() then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;
  if v_subject is null or char_length(v_subject) not between 1 and 120
     or v_body is null or char_length(v_body) not between 1 and 4000 then
    raise exception 'SUPPORT_INVALID_INPUT' using errcode = '22023';
  end if;

  insert into public.support_tickets (user_id, subject, created_at, updated_at)
  values (auth.uid(), v_subject, v_at, v_at) returning id into v_id;
  insert into public.support_ticket_messages (ticket_id, sender, body, created_at)
  values (v_id, 'user', v_body, v_at);
  return v_id;
end
$fn$;

create or replace function public.support_ticket_reply(p_ticket_id uuid, p_body text, p_as_support boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_at timestamptz;
  v_body text := regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if p_as_support then
    perform public.admin_require('support');
  elsif not public.support_ticket_user_active() then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;
  if p_as_support is null or v_body is null or char_length(v_body) not between 1 and 4000 then
    raise exception 'SUPPORT_INVALID_INPUT' using errcode = '22023';
  end if;

  perform 1 from public.support_tickets t
  where t.id = p_ticket_id and (p_as_support or t.user_id = auth.uid())
  for update;
  if not found then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;

  v_at := clock_timestamp();
  insert into public.support_ticket_messages (ticket_id, sender, body, created_at)
  values (p_ticket_id, case when p_as_support then 'support' else 'user' end, v_body, v_at);
  update public.support_tickets t set updated_at = v_at where t.id = p_ticket_id;

  if p_as_support then
    perform public.admin_audit_write(
      'support.reply', 'Odgovor na tiket', 'Korisnička podrška', 'support_ticket', p_ticket_id::text
    );
  end if;
end
$fn$;

create or replace function public.support_ticket_mark_read(p_ticket_id uuid, p_message_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.support_ticket_user_active() then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;
  if p_message_ids is null or cardinality(p_message_ids) > 100 then
    raise exception 'SUPPORT_INVALID_INPUT' using errcode = '22023';
  end if;

  perform 1 from public.support_tickets t where t.id = p_ticket_id and t.user_id = auth.uid() for update;
  if not found then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;

  update public.support_ticket_messages m set read_at = clock_timestamp()
  where m.ticket_id = p_ticket_id and m.id = any(p_message_ids) and m.sender = 'support' and m.read_at is null;
  if found then
    -- Notify all tabs without moving the ticket to the top of the inbox.
    update public.support_tickets t set updated_at = t.updated_at where t.id = p_ticket_id;
  end if;
end
$fn$;

create or replace function public.support_ticket_unread_count()
returns integer
language sql
stable
set search_path = ''
as $fn$
  select count(*)::integer
  from public.support_tickets t
  join public.support_ticket_messages m on m.ticket_id = t.id
  where t.user_id = (select auth.uid()) and m.sender = 'support' and m.read_at is null
$fn$;

create or replace function public.support_ticket_unread_ids(p_ticket_ids uuid[])
returns setof uuid
language sql
stable
set search_path = ''
as $fn$
  select distinct m.ticket_id
  from public.support_tickets t
  join public.support_ticket_messages m on m.ticket_id = t.id
  where cardinality(p_ticket_ids) <= 25 and t.id = any(p_ticket_ids)
    and t.user_id = (select auth.uid()) and m.sender = 'support' and m.read_at is null
$fn$;

create or replace function public.support_ticket_admin_list(p_offset integer)
returns table (
  id uuid, user_id uuid, subject text, created_at timestamptz, updated_at timestamptz,
  sender_name text, sender_email text, problem_preview text
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  return query
    select page.id, page.user_id, page.subject, page.created_at, page.updated_at,
      nullif(btrim(p.full_name), ''), u.email::text,
      (select left(m.body, 140) from public.support_ticket_messages m
       where m.ticket_id = page.id and m.sender = 'user' order by m.created_at, m.id limit 1)
    from (
      select t.* from public.support_tickets t order by t.updated_at desc, t.id desc
      limit 26 offset greatest(p_offset, 0)
    ) page
    join auth.users u on u.id = page.user_id
    left join public.profiles p on p.id = page.user_id
    order by page.updated_at desc, page.id desc;
end
$fn$;

create or replace function public.support_ticket_admin_get(p_ticket_id uuid)
returns table (
  id uuid, user_id uuid, subject text, created_at timestamptz, updated_at timestamptz,
  sender_name text, sender_email text, problem_preview text
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('support');
  return query
    select t.id, t.user_id, t.subject, t.created_at, t.updated_at,
      nullif(btrim(p.full_name), ''), u.email::text,
      (select left(m.body, 140) from public.support_ticket_messages m
       where m.ticket_id = t.id and m.sender = 'user' order by m.created_at, m.id limit 1)
    from public.support_tickets t
    join auth.users u on u.id = t.user_id
    left join public.profiles p on p.id = t.user_id
    where t.id = p_ticket_id;
end
$fn$;

revoke all on function public.support_ticket_user_active(),
  public.support_ticket_create(text, text), public.support_ticket_reply(uuid, text, boolean),
  public.support_ticket_mark_read(uuid, uuid[]), public.support_ticket_unread_count(),
  public.support_ticket_unread_ids(uuid[]), public.support_ticket_admin_list(integer),
  public.support_ticket_admin_get(uuid) from public, anon, authenticated, service_role;
grant execute on function public.support_ticket_user_active(),
  public.support_ticket_create(text, text), public.support_ticket_reply(uuid, text, boolean),
  public.support_ticket_mark_read(uuid, uuid[]), public.support_ticket_unread_count(),
  public.support_ticket_unread_ids(uuid[]), public.support_ticket_admin_list(integer),
  public.support_ticket_admin_get(uuid) to authenticated;

do $realtime$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_tickets'
     ) then
    alter publication supabase_realtime add table public.support_tickets;
  end if;
end
$realtime$;
  $migration_sql$;
end
$apply_migration$;
