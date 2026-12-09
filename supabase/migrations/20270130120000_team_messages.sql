-- Team chat: one conversation per workspace, readable and writable by every member.
-- Default privileges are revoked since 20270129120400_grants_hygiene.sql, so grants are explicit.

create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists team_messages_workspace_recent_idx
  on public.team_messages (workspace_id, created_at desc, id desc);
create index if not exists team_messages_user_idx
  on public.team_messages (user_id);

alter table public.team_messages enable row level security;

revoke all on table public.team_messages from public, anon, authenticated;
grant select on table public.team_messages to authenticated;
-- user_id and created_at come from the defaults; a client cannot post as someone else.
grant insert (workspace_id, body) on table public.team_messages to authenticated;

drop policy if exists team_messages_read on public.team_messages;
create policy team_messages_read on public.team_messages for select to authenticated
  using ((select public.is_member(workspace_id, 'cook')));

drop policy if exists team_messages_write on public.team_messages;
create policy team_messages_write on public.team_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_member(workspace_id, 'cook'))
  );

-- Live delivery (Realtime applies the read policy above per subscriber).
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_messages'
  ) then
    alter publication supabase_realtime add table public.team_messages;
  end if;
end
$$;
