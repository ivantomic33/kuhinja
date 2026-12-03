-- =============================================================================
-- HACCP evidencija: merenja temperature i čišćenje (append-only, za inspekciju)
-- =============================================================================
-- Available on every plan; any workspace member (cook+) can log and read.
-- Rows are never updated or deleted — a wrong entry gets a new entry with a note.

create table if not exists public.haccp_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null
    constraint haccp_entries_kind_check check (kind in ('temperature', 'cleaning')),
  -- Temperature: point type drives the critical limit (see lib/haccp/limits.ts).
  point_type text
    constraint haccp_entries_point_type_check check (
      point_type is null or point_type in ('hladnjak', 'zamrzivac', 'toplo', 'termicka')
    ),
  -- "Frižider 1", "Radne površine", ...
  point text not null
    constraint haccp_entries_point_length check (length(trim(point)) between 1 and 120),
  temperature_c numeric(5, 1)
    constraint haccp_entries_temperature_range check (
      temperature_c is null or temperature_c between -60 and 300
    ),
  corrective_action text
    constraint haccp_entries_corrective_length check (
      corrective_action is null or length(corrective_action) <= 500
    ),
  note text
    constraint haccp_entries_note_length check (note is null or length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  -- Who signed the entry, frozen at insert (inspectors read names, not ids).
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  constraint haccp_entries_kind_shape check (
    (kind = 'temperature' and point_type is not null and temperature_c is not null)
    or (kind = 'cleaning' and point_type is null and temperature_c is null)
  )
);

create index if not exists haccp_entries_workspace_created_idx
  on public.haccp_entries (workspace_id, created_at desc);

alter table public.haccp_entries enable row level security;

revoke all on table public.haccp_entries from anon, authenticated;
grant select, insert on table public.haccp_entries to authenticated;

drop policy if exists haccp_entries_select_member on public.haccp_entries;
create policy haccp_entries_select_member
  on public.haccp_entries
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

drop policy if exists haccp_entries_insert_member on public.haccp_entries;
create policy haccp_entries_insert_member
  on public.haccp_entries
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and created_by = auth.uid()
  );

-- Server-owned fields: signer name and timestamp cannot be supplied by the client.
create or replace function public.haccp_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.created_by := auth.uid();
  new.created_at := now();
  select coalesce(nullif(trim(p.full_name), ''), u.email, '')
    into new.created_by_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = new.created_by;
  new.created_by_name := coalesce(new.created_by_name, '');
  return new;
end;
$$;

drop trigger if exists haccp_entries_before_insert on public.haccp_entries;
create trigger haccp_entries_before_insert
  before insert on public.haccp_entries
  for each row
  execute function public.haccp_entries_before_insert();

create or replace function public.haccp_entries_reject_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'HACCP_IMMUTABLE'
    using errcode = 'P0001',
          hint = 'HACCP entries cannot be updated or deleted; add a new entry with a note.';
end;
$$;

drop trigger if exists haccp_entries_no_update on public.haccp_entries;
create trigger haccp_entries_no_update
  before update on public.haccp_entries
  for each row
  execute function public.haccp_entries_reject_mutation();

-- No delete trigger on purpose: clients have no delete grant, and the
-- workspace cascade (account deletion) must still be able to remove rows.

-- These routines execute as triggers. Direct client roles need no EXECUTE.
revoke execute on function public.haccp_entries_before_insert(),
  public.haccp_entries_reject_mutation()
  from public, anon, authenticated;
