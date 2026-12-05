-- =============================================================================
-- Stolovi (korak 1): raspored stolova u sali — Pro+ (feature 'tableReservations')
-- =============================================================================
-- * Čitanje: šef+ člana workspace-a (RLS). Izmene samo kroz save_floor_tables
--   (menadžer+, Pro+), koji ceo raspored snima odjednom.
-- * Kad vlasnik izgubi Pro, redovi ostaju; editor se zaključava.
-- * Koordinate su centar stola u centimetrima od gornjeg levog ugla sale.

-- ---------------------------------------------------------------------------
-- Feature flag: tableReservations (Pro+). Telo preuzeto iz
-- 20270105130000_google_reviews.sql uz dodatu granu za stolove.
-- ---------------------------------------------------------------------------
create or replace function tenant_private.workspace_has_feature(
  p_workspace_id uuid,
  p_feature text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_plan text;
  v_paddle_id text;
  v_pro_plus boolean;
  v_starter_plus boolean;
begin
  if p_workspace_id is null or p_feature is null or length(trim(p_feature)) = 0 then
    return false;
  end if;

  select wm.user_id into v_owner
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.role = 'owner'
  order by wm.created_at asc, wm.user_id
  limit 1;

  if v_owner is null then
    return false;
  end if;

  select ent.plan, (ent.subscription).paddle_subscription_id
  into v_plan, v_paddle_id
  from public.billing_entitlement_row(v_owner) ent;
  v_plan := coalesce(v_plan, 'free');
  v_pro_plus := v_plan in ('pro', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'team', 'business');

  return case p_feature
    when 'allergens' then v_starter_plus
    when 'pos_import' then v_pro_plus
    when 'accounting_norms' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free' and v_paddle_id is not null
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_pro_plus
    when 'foodCostVariance' then v_pro_plus
    when 'foodCostAlarm' then v_starter_plus
    when 'food_cost_alarm' then v_starter_plus
    when 'stockAlerts' then v_starter_plus
    when 'stock_alerts' then v_starter_plus
    when 'purchaseOrders' then v_pro_plus
    when 'purchase_orders' then v_pro_plus
    when 'basicReports' then v_pro_plus
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_pro_plus
    when 'teamMembers' then v_plan <> 'free'
    when 'waste_log' then v_starter_plus
    when 'wasteLog' then v_starter_plus
    when 'waste_export_csv' then v_starter_plus
    when 'wasteExportCsv' then v_starter_plus
    when 'waste_export_pdf_xlsx' then v_pro_plus
    when 'wasteExportPdfXlsx' then v_pro_plus
    when 'reviewAlerts' then v_pro_plus
    when 'review_alerts' then v_pro_plus
    when 'tableReservations' then v_pro_plus
    else false
  end;
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- floor_tables
-- ---------------------------------------------------------------------------
create table if not exists public.floor_tables (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- "T5", "Terasa 2"
  name text not null
    constraint floor_tables_name_length check (length(trim(name)) between 1 and 40),
  shape text not null
    constraint floor_tables_shape_check check (shape in ('round', 'square', 'rect')),
  seats smallint not null
    constraint floor_tables_seats_check check (seats in (2, 4, 6, 8)),
  x integer not null constraint floor_tables_x_range check (x between 0 and 5000),
  y integer not null constraint floor_tables_y_range check (y between 0 and 5000),
  rotation smallint not null default 0
    constraint floor_tables_rotation_range check (rotation between 0 and 359),
  zone text not null default 'sala'
    constraint floor_tables_zone_check check (zone in ('sala', 'terasa')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Deferred so a save can swap two names (T1 <-> T2) in one statement.
  constraint floor_tables_name_unique unique (workspace_id, name) deferrable initially deferred
);

alter table public.floor_tables enable row level security;

revoke all on table public.floor_tables from anon, authenticated;
grant select on table public.floor_tables to authenticated;

drop policy if exists floor_tables_select_member on public.floor_tables;
create policy floor_tables_select_member
  on public.floor_tables
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- ---------------------------------------------------------------------------
-- save_floor_tables: zameni ceo raspored workspace-a (atomično)
-- ---------------------------------------------------------------------------
-- p_tables: [{id?, name, shape, seats, x, y, rotation, zone}]. Postojeći id
-- ovog workspace-a se ažurira, sto koji nije u listi se briše, ostalo je novo.
create or replace function public.save_floor_tables(p_workspace_id uuid, p_tables jsonb)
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
  if jsonb_typeof(p_tables) is distinct from 'array' or jsonb_array_length(p_tables) > 200 then
    raise exception 'INVALID_TABLES' using errcode = '22023';
  end if;

  -- One save at a time per workspace.
  perform 1 from public.workspaces where id = p_workspace_id for update;

  delete from public.floor_tables f
  where f.workspace_id = p_workspace_id
    and f.id not in (
      select t.id from jsonb_to_recordset(p_tables) as t(id uuid) where t.id is not null
    );

  return query
  insert into public.floor_tables as f (id, workspace_id, name, shape, seats, x, y, rotation, zone)
  select
    -- An id from another workspace never matches: it becomes a new row here.
    case when exists (
      select 1 from public.floor_tables e where e.id = t.id and e.workspace_id = p_workspace_id
    ) then t.id else gen_random_uuid() end,
    p_workspace_id, trim(t.name), t.shape, t.seats, t.x, t.y, t.rotation, coalesce(t.zone, 'sala')
  from jsonb_to_recordset(p_tables)
    as t(id uuid, name text, shape text, seats smallint, x integer, y integer, rotation smallint, zone text)
  on conflict (id) do update set
    name = excluded.name,
    shape = excluded.shape,
    seats = excluded.seats,
    x = excluded.x,
    y = excluded.y,
    rotation = excluded.rotation,
    zone = excluded.zone,
    updated_at = now()
  returning f.*;
end;
$$;

revoke all on function public.save_floor_tables(uuid, jsonb) from public, anon;
grant execute on function public.save_floor_tables(uuid, jsonb) to authenticated;
