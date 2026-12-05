-- =============================================================================
-- Stolovi (korak 2): izgled lokala — dimenzije sale i elementi prostora
-- =============================================================================
-- * Jedan red po workspace-u: širina/dužina sale (cm) i elementi (zid, vrata,
--   prozor, šank, pult, kuhinja, toalet, terasa, biljka) kao jsonb niz.
-- * Čitanje: šef+ (RLS). Izmene samo kroz save_floor_layout (menadžer+, Pro+),
--   koji u istoj transakciji snima i stolove (save_floor_tables).
-- * Oblik elemenata proverava server action (zod); stranica odbacuje loše stavke.

create table if not exists public.floor_plans (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  width integer not null default 1000
    constraint floor_plans_width_range check (width between 300 and 5000),
  height integer not null default 600
    constraint floor_plans_height_range check (height between 300 and 5000),
  -- [{kind, x, y, w, h, rotation}]
  items jsonb not null default '[]'::jsonb
    constraint floor_plans_items_array check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.floor_plans enable row level security;

revoke all on table public.floor_plans from anon, authenticated;
grant select on table public.floor_plans to authenticated;

drop policy if exists floor_plans_select_member on public.floor_plans;
create policy floor_plans_select_member
  on public.floor_plans
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- ---------------------------------------------------------------------------
-- save_floor_layout: sala + elementi + stolovi, atomično
-- ---------------------------------------------------------------------------
create or replace function public.save_floor_layout(
  p_workspace_id uuid,
  p_width integer,
  p_height integer,
  p_items jsonb,
  p_tables jsonb
)
returns setof public.floor_tables
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_member(p_workspace_id, 'manager') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not tenant_private.workspace_has_feature(p_workspace_id, 'tableReservations') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  perform 1 from public.workspaces where id = p_workspace_id for update;

  insert into public.floor_plans as fp (workspace_id, width, height, items)
  values (p_workspace_id, p_width, p_height, coalesce(p_items, '[]'::jsonb))
  on conflict (workspace_id) do update set
    width = excluded.width,
    height = excluded.height,
    items = excluded.items,
    updated_at = now();

  return query select * from public.save_floor_tables(p_workspace_id, p_tables);
end;
$$;

revoke all on function public.save_floor_layout(uuid, integer, integer, jsonb, jsonb) from public, anon;
grant execute on function public.save_floor_layout(uuid, integer, integer, jsonb, jsonb) to authenticated;
