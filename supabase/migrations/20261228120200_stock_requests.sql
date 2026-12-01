-- Redesign PR 4: stock_requests (Trebovanje) + create_stock_request, cook_my_requests, cook_shortages with requests.
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Redesign PR 4 — cook requests (Trebovanje), decision 4 / D1 / D2.
-- Table stock_requests + RLS, cook-safe RPCs create_stock_request and
-- cook_my_requests, and cook_shortages extended with pending requests.
-- =====================================================================
create table if not exists public.stock_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  qty numeric(12, 3) not null constraint stock_requests_qty_check check (qty > 0 and qty <= 100000),
  unit text not null,
  needed_by text not null
    constraint stock_requests_needed_by_check
    check (needed_by in ('sutra_ujutru', 'danas_do_15', 'za_vikend')),
  reason text constraint stock_requests_reason_len check (reason is null or char_length(reason) <= 200),
  status text not null default 'na_cekanju'
    constraint stock_requests_status_check
    check (status in ('na_cekanju', 'naruceno', 'primljeno', 'odbijeno')),
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  requested_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz
);

create index if not exists stock_requests_ws_status_idx
  on public.stock_requests (workspace_id, venue_id, status, created_at desc);
create index if not exists stock_requests_requester_idx
  on public.stock_requests (requested_by, created_at desc);
create index if not exists stock_requests_po_idx
  on public.stock_requests (purchase_order_id) where purchase_order_id is not null;

alter table public.stock_requests enable row level security;

revoke all on table public.stock_requests from anon;
revoke all on table public.stock_requests from public;
grant select, insert, update, delete on table public.stock_requests to authenticated;

drop policy if exists stock_requests_select_own on public.stock_requests;
create policy stock_requests_select_own on public.stock_requests
  for select to authenticated
  using (requested_by = (select auth.uid()) and public.is_member(workspace_id, 'cook'));

drop policy if exists stock_requests_select_chef on public.stock_requests;
create policy stock_requests_select_chef on public.stock_requests
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists stock_requests_insert_member on public.stock_requests;
create policy stock_requests_insert_member on public.stock_requests
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and requested_by = (select auth.uid())
    and status = 'na_cekanju'
    and purchase_order_id is null
    and decided_by is null
    and exists (select 1 from public.venues v
                where v.id = venue_id and v.workspace_id = stock_requests.workspace_id)
    and exists (select 1 from public.ingredients i
                where i.id = ingredient_id and i.workspace_id = stock_requests.workspace_id)
  );

-- D2: no UPDATE / DELETE policy for cooks.
drop policy if exists stock_requests_update_chef on public.stock_requests;
create policy stock_requests_update_chef on public.stock_requests
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));

drop policy if exists stock_requests_delete_chef on public.stock_requests;
create policy stock_requests_delete_chef on public.stock_requests
  for delete to authenticated
  using (public.is_member(workspace_id, 'chef'));

comment on table public.stock_requests is
  'Trebovanje: namirnice koje kuvar ili šef traži. Kuvar ne menja niti povlači zahtev (D2).';

-- ---------------------------------------------------------------------
-- create_stock_request: the only insert path for cooks (§6.3 step 5).
-- ---------------------------------------------------------------------
create or replace function public.create_stock_request(
  p_venue_id uuid,
  p_ingredient_id uuid,
  p_qty numeric,
  p_needed_by text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_unit text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_pending integer;
  v_id uuid;
begin
  if v_uid is null or p_venue_id is null or p_ingredient_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select i.unit into v_unit
  from public.ingredients i
  where i.id = p_ingredient_id and i.workspace_id = v_workspace;
  if v_unit is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_qty is null or p_qty <= 0 or p_qty > 100000 or round(p_qty, 3) <> p_qty then
    raise exception 'INVALID_QUANTITY' using errcode = '22023';
  end if;
  if p_needed_by is null or p_needed_by not in ('sutra_ujutru', 'danas_do_15', 'za_vikend') then
    raise exception 'INVALID_NEEDED_BY' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 200 then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;

  -- Serialise per user+venue so the cap cannot be raced.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('stock_requests:' || v_uid::text || ':' || p_venue_id::text, 0)
  );
  select count(*) into v_pending
  from public.stock_requests r
  where r.requested_by = v_uid and r.venue_id = p_venue_id and r.status = 'na_cekanju';
  if v_pending >= 30 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

  insert into public.stock_requests (
    workspace_id, venue_id, ingredient_id, qty, unit, needed_by, reason, requested_by
  ) values (
    v_workspace, p_venue_id, p_ingredient_id, p_qty, v_unit, p_needed_by, v_reason, v_uid
  )
  returning id into v_id;

  return v_id;
end;
$fn$;

-- ---------------------------------------------------------------------
-- cook_my_requests: caller's own last 20 requests, no prices.
-- ---------------------------------------------------------------------
create or replace function public.cook_my_requests(p_venue_id uuid)
returns table (
  id uuid,
  ingredient_name text,
  qty numeric,
  unit text,
  needed_by text,
  reason text,
  status text,
  created_at timestamptz,
  purchase_order_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_workspace uuid;
begin
  if auth.uid() is null or p_venue_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    i.name,
    r.qty::numeric,
    r.unit,
    r.needed_by,
    r.reason,
    r.status,
    r.created_at,
    po.number::text
  from public.stock_requests r
  join public.ingredients i on i.id = r.ingredient_id
  left join public.purchase_orders po on po.id = r.purchase_order_id
  where r.venue_id = p_venue_id
    and r.requested_by = auth.uid()
  order by r.created_at desc
  limit 20;
end;
$fn$;

-- ---------------------------------------------------------------------
-- cook_shortages: below minimum / out (PR 2) + pending requests (status
-- 'zahtev', summed qty, no requester). Same signature as PR 2.
-- ---------------------------------------------------------------------
create or replace function public.cook_shortages(p_venue_id uuid)
returns table (
  ingredient_id uuid,
  name text,
  unit text,
  qty numeric,
  min_qty numeric,
  status text
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_workspace uuid;
begin
  if auth.uid() is null or p_venue_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select x.ingredient_id, x.name, x.unit, x.qty, x.min_qty, x.status
  from (
    select
      s.ingredient_id,
      i.name,
      i.unit::text as unit,
      s.qty::numeric as qty,
      s.min_qty::numeric as min_qty,
      case when s.qty <= 0 then 'nestalo' else 'nisko' end as status,
      case when s.qty <= 0 then 0 else 1 end as rank
    from public.stock_levels s
    join public.ingredients i on i.id = s.ingredient_id
    where s.venue_id = p_venue_id
      and (s.qty <= 0 or (s.min_qty > 0 and s.qty < s.min_qty))
    union all
    select
      r.ingredient_id,
      i.name,
      min(r.unit) as unit,
      sum(r.qty)::numeric as qty,
      null::numeric as min_qty,
      'zahtev' as status,
      2 as rank
    from public.stock_requests r
    join public.ingredients i on i.id = r.ingredient_id
    where r.venue_id = p_venue_id and r.status = 'na_cekanju'
    group by r.ingredient_id, i.name
  ) x
  order by x.rank, lower(x.name);
end;
$fn$;

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'public.create_stock_request(uuid, uuid, numeric, text, text)',
    'public.cook_my_requests(uuid)',
    'public.cook_shortages(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$grants$;

$migration_sql$;
end
$apply_migration$;
