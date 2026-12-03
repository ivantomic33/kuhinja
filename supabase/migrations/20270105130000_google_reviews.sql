-- Google recenzije (faza 1): veza sa Google Business Profile nalogom, sinhronizovane
-- recenzije i upozorenje za novu lošu recenziju (1–3★).
--
-- Bezbednost:
-- * refresh token je šifrovan u aplikaciji (AES-256-GCM, GOOGLE_TOKEN_KEY) i kolona
--   token_ciphertext nije dodeljena roli authenticated (column-level grant).
-- * Sve izmene rade server rute sa service role ključem posle provere uloge.
-- * Plan: Pro+ (feature 'reviewAlerts'); Starter je ukinut (20270105120000_plans_free_pro_business).

-- ---------------------------------------------------------------------------
-- Feature flag: reviewAlerts (Pro+). Telo je preuzeto iz
-- 20261223120000_pilot_entitlements.sql uz dodatu granu za recenzije.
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
    else false
  end;
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- google_connections: jedna Google lokacija po workspace-u
-- ---------------------------------------------------------------------------
create table if not exists public.google_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  connected_by uuid references auth.users (id) on delete set null,
  google_email text check (google_email is null or char_length(google_email) <= 320),
  -- 'pick_location' = nalog povezan, vlasnik još bira lokaciju; 'active'; 'error' = token opozvan / API greška.
  status text not null default 'pick_location' check (status in ('pick_location', 'active', 'error')),
  -- accounts/{a}/locations/{l} — v4 resource name za recenzije.
  location_name text check (location_name is null or location_name ~ '^accounts/[0-9]+/locations/[0-9]+$'),
  location_title text check (location_title is null or char_length(location_title) <= 200),
  -- Ponuđene lokacije dok je status 'pick_location': [{name, title, address}].
  locations jsonb not null default '[]'::jsonb check (jsonb_typeof(locations) = 'array'),
  token_ciphertext text not null,
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  updated_at timestamptz not null default now()
);

create index if not exists google_connections_active_idx
  on public.google_connections (last_sync_at nulls first)
  where status = 'active';

alter table public.google_connections enable row level security;
revoke all on table public.google_connections from public, anon, authenticated;
-- Bez token_ciphertext: klijent nikad ne vidi ni šifrovan token.
grant select (
  id, workspace_id, google_email, status, location_name, location_title, locations,
  connected_at, last_sync_at, last_error, updated_at
) on public.google_connections to authenticated;

drop policy if exists google_connections_select_manager on public.google_connections;
create policy google_connections_select_manager on public.google_connections
  for select to authenticated
  using (public.is_member(workspace_id, 'manager'));

-- ---------------------------------------------------------------------------
-- google_reviews
-- ---------------------------------------------------------------------------
create table if not exists public.google_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  google_review_id text not null check (char_length(google_review_id) between 1 and 300),
  rating smallint check (rating is null or rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 10000),
  reviewer_name text check (reviewer_name is null or char_length(reviewer_name) <= 200),
  created_at_google timestamptz not null,
  updated_at_google timestamptz not null,
  reply_comment text check (reply_comment is null or char_length(reply_comment) <= 4096),
  reply_updated_at timestamptz,
  synced_at timestamptz not null default now(),
  constraint google_reviews_workspace_review_unique unique (workspace_id, google_review_id)
);

create index if not exists google_reviews_workspace_created_idx
  on public.google_reviews (workspace_id, created_at_google desc);
create index if not exists google_reviews_workspace_unreplied_idx
  on public.google_reviews (workspace_id, created_at_google desc)
  where reply_comment is null;

alter table public.google_reviews enable row level security;
revoke all on table public.google_reviews from public, anon, authenticated;
grant select on table public.google_reviews to authenticated;

drop policy if exists google_reviews_select_chef on public.google_reviews;
create policy google_reviews_select_chef on public.google_reviews
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists google_reviews_require_paid_access on public.google_reviews;
create policy google_reviews_require_paid_access on public.google_reviews as restrictive
  for select to authenticated
  using (public.workspace_has_feature(workspace_id, 'reviewAlerts'));

-- ---------------------------------------------------------------------------
-- alerts: nova vrsta review_negative (subject_id = google_reviews.id)
-- ---------------------------------------------------------------------------
alter table public.alerts drop constraint if exists alerts_kind_check;
alter table public.alerts
  add constraint alerts_kind_check
  check (kind in ('food_cost_over_target', 'low_stock', 'review_negative'));

drop policy if exists alerts_require_paid_access on public.alerts;
create policy alerts_require_paid_access on public.alerts as restrictive
  for select to authenticated using (
    public.workspace_has_feature(workspace_id, case kind
      when 'low_stock' then 'stockAlerts'
      when 'food_cost_over_target' then 'foodCostAlarm'
      when 'review_negative' then 'reviewAlerts'
    end)
  );
