-- Combined Supabase migrations, ordered by filename.
-- Apply the entire file to a fresh Supabase database.
-- For an existing database, apply only its pending migrations.
-- Source: supabase/migrations/*.sql (68 files).

begin;

-- BEGIN MIGRATION: 20250322000000_initial_schema.sql
-- =============================================================================
-- Initial schema: profiles, venues, ingredients, recipes, checklists
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  plan text not null default 'free'
    constraint profiles_plan_check check (plan in ('free', 'pro')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

alter table public.profiles enable row level security;

-- Column-level grants: users may only update full_name
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name) on table public.profiles to authenticated;

create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can update own full_name"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- venues
-- ---------------------------------------------------------------------------

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint venues_name_not_blank check (char_length(trim(name)) > 0)
);

create index if not exists venues_owner_id_idx on public.venues (owner_id);

create trigger venues_set_updated_at
  before update on public.venues
  for each row
  execute function public.set_updated_at();

alter table public.venues enable row level security;

revoke all on table public.venues from anon, authenticated;
grant select, insert, update, delete on table public.venues to authenticated;

create policy "Owners can select own venues"
  on public.venues
  for select
  to authenticated
  using (auth.uid() = owner_id);

create policy "Owners can insert own venues"
  on public.venues
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners can update own venues"
  on public.venues
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Owners can delete own venues"
  on public.venues
  for delete
  to authenticated
  using (auth.uid() = owner_id);

-- True when the current user owns the given venue.
-- Must be created after public.venues (SQL functions resolve relations at create time).
create or replace function public.is_venue_owner(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.venues v
    where v.id = p_venue_id
      and v.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_venue_owner(uuid) from public;
grant execute on function public.is_venue_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ingredients
-- ---------------------------------------------------------------------------

create table if not exists public.ingredients (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null,
  unit text not null,
  price numeric(14, 4) not null default 0,
  waste_percent numeric(5, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ingredients_name_not_blank check (char_length(trim(name)) > 0),
  constraint ingredients_unit_check check (
    unit in ('g', 'kg', 'ml', 'l', 'kom', 'pak')
  ),
  constraint ingredients_price_nonnegative check (price >= 0),
  constraint ingredients_waste_percent_range check (
    waste_percent >= 0 and waste_percent < 100
  ),
  constraint ingredients_venue_name_unique unique (venue_id, name)
);

create index if not exists ingredients_venue_id_idx
  on public.ingredients (venue_id);

create trigger ingredients_set_updated_at
  before update on public.ingredients
  for each row
  execute function public.set_updated_at();

alter table public.ingredients enable row level security;

revoke all on table public.ingredients from anon, authenticated;
grant select, insert, update, delete on table public.ingredients to authenticated;

create policy "Owners can select venue ingredients"
  on public.ingredients
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue ingredients"
  on public.ingredients
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue ingredients"
  on public.ingredients
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue ingredients"
  on public.ingredients
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- ingredient_price_history
-- ---------------------------------------------------------------------------

create table if not exists public.ingredient_price_history (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null
    references public.ingredients (id) on delete cascade,
  price numeric(14, 4) not null,
  recorded_at timestamptz not null default now(),
  constraint ingredient_price_history_price_nonnegative check (price >= 0)
);

create index if not exists ingredient_price_history_ingredient_id_idx
  on public.ingredient_price_history (ingredient_id);

create index if not exists ingredient_price_history_recorded_at_idx
  on public.ingredient_price_history (ingredient_id, recorded_at desc);

alter table public.ingredient_price_history enable row level security;

revoke all on table public.ingredient_price_history from anon, authenticated;
grant select, insert, update, delete on table public.ingredient_price_history
  to authenticated;

create policy "Owners can select ingredient price history"
  on public.ingredient_price_history
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can insert ingredient price history"
  on public.ingredient_price_history
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can update ingredient price history"
  on public.ingredient_price_history
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  )
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can delete ingredient price history"
  on public.ingredient_price_history
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

-- Auto-log price on insert and when price changes
create or replace function public.log_ingredient_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (new.id, new.price);
  elsif tg_op = 'UPDATE' and new.price is distinct from old.price then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (new.id, new.price);
  end if;
  return new;
end;
$$;

create trigger ingredients_log_price_change
  after insert or update of price on public.ingredients
  for each row
  execute function public.log_ingredient_price_change();

-- ---------------------------------------------------------------------------
-- recipes
-- ---------------------------------------------------------------------------

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null,
  description text,
  portions numeric(10, 2) not null default 1,
  selling_price numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipes_name_not_blank check (char_length(trim(name)) > 0),
  constraint recipes_portions_positive check (portions > 0),
  constraint recipes_selling_price_nonnegative check (selling_price >= 0),
  constraint recipes_venue_name_unique unique (venue_id, name)
);

create index if not exists recipes_venue_id_idx on public.recipes (venue_id);

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row
  execute function public.set_updated_at();

alter table public.recipes enable row level security;

revoke all on table public.recipes from anon, authenticated;
grant select, insert, update, delete on table public.recipes to authenticated;

create policy "Owners can select venue recipes"
  on public.recipes
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue recipes"
  on public.recipes
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue recipes"
  on public.recipes
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue recipes"
  on public.recipes
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- recipe_items
-- ---------------------------------------------------------------------------

create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(14, 4) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipe_items_quantity_positive check (quantity > 0),
  constraint recipe_items_recipe_ingredient_unique unique (recipe_id, ingredient_id)
);

create index if not exists recipe_items_recipe_id_idx
  on public.recipe_items (recipe_id);

create index if not exists recipe_items_ingredient_id_idx
  on public.recipe_items (ingredient_id);

create trigger recipe_items_set_updated_at
  before update on public.recipe_items
  for each row
  execute function public.set_updated_at();

-- Ingredient and recipe must belong to the same venue
create or replace function public.enforce_recipe_item_same_venue()
returns trigger
language plpgsql
as $$
declare
  recipe_venue uuid;
  ingredient_venue uuid;
begin
  select r.venue_id into recipe_venue
  from public.recipes r
  where r.id = new.recipe_id;

  select i.venue_id into ingredient_venue
  from public.ingredients i
  where i.id = new.ingredient_id;

  if recipe_venue is null then
    raise exception 'Recipe not found';
  end if;

  if ingredient_venue is null then
    raise exception 'Ingredient not found';
  end if;

  if recipe_venue <> ingredient_venue then
    raise exception 'Ingredient and recipe must belong to the same venue';
  end if;

  return new;
end;
$$;

create trigger recipe_items_same_venue
  before insert or update on public.recipe_items
  for each row
  execute function public.enforce_recipe_item_same_venue();

alter table public.recipe_items enable row level security;

revoke all on table public.recipe_items from anon, authenticated;
grant select, insert, update, delete on table public.recipe_items to authenticated;

create policy "Owners can select recipe items"
  on public.recipe_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can insert recipe items"
  on public.recipe_items
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can update recipe items"
  on public.recipe_items
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  )
  with check (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can delete recipe items"
  on public.recipe_items
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

-- ---------------------------------------------------------------------------
-- checklist_templates
-- ---------------------------------------------------------------------------

create table if not exists public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_templates_name_not_blank check (char_length(trim(name)) > 0),
  constraint checklist_templates_items_is_array check (jsonb_typeof(items) = 'array'),
  constraint checklist_templates_venue_name_unique unique (venue_id, name)
);

create index if not exists checklist_templates_venue_id_idx
  on public.checklist_templates (venue_id);

create trigger checklist_templates_set_updated_at
  before update on public.checklist_templates
  for each row
  execute function public.set_updated_at();

alter table public.checklist_templates enable row level security;

revoke all on table public.checklist_templates from anon, authenticated;
grant select, insert, update, delete on table public.checklist_templates
  to authenticated;

create policy "Owners can select venue checklist templates"
  on public.checklist_templates
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue checklist templates"
  on public.checklist_templates
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue checklist templates"
  on public.checklist_templates
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue checklist templates"
  on public.checklist_templates
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- Free-plan limits: max 20 ingredients and 5 recipes per venue
-- ---------------------------------------------------------------------------

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  if coalesce(v_plan, 'free') <> 'free' then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception
        'Free plan limit exceeded: maximum 20 ingredients per venue';
    end if;
  elsif tg_table_name = 'recipes' then
    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 5 then
      raise exception
        'Free plan limit exceeded: maximum 5 recipes per venue';
    end if;
  end if;

  return new;
end;
$$;

create trigger ingredients_enforce_free_limit
  before insert on public.ingredients
  for each row
  execute function public.enforce_free_limit();

create trigger recipes_enforce_free_limit
  before insert on public.recipes
  for each row
  execute function public.enforce_free_limit();

-- ---------------------------------------------------------------------------
-- Signup: create profile + default venue
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, coalesce(v_full_name, ''));

  insert into public.venues (owner_id, name)
  values (new.id, coalesce(v_venue_name, 'Moj lokal'));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
-- END MIGRATION: 20250322000000_initial_schema.sql

-- BEGIN MIGRATION: 20250323120000_checklist_runs.sql
-- =============================================================================
-- checklist_runs + free-plan template limit
-- =============================================================================

-- ---------------------------------------------------------------------------
-- checklist_runs: per-shift progress against a template
-- ---------------------------------------------------------------------------

create table if not exists public.checklist_runs (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  template_id uuid not null references public.checklist_templates (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active'
    constraint checklist_runs_status_check check (status in ('active', 'completed')),
  checked_item_ids jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_runs_checked_is_array check (jsonb_typeof(checked_item_ids) = 'array')
);

create index if not exists checklist_runs_venue_id_idx
  on public.checklist_runs (venue_id);

create index if not exists checklist_runs_template_id_idx
  on public.checklist_runs (template_id);

create index if not exists checklist_runs_user_id_idx
  on public.checklist_runs (user_id);

-- At most one active run per user + template
create unique index if not exists checklist_runs_one_active_per_user_template
  on public.checklist_runs (user_id, template_id)
  where (status = 'active');

create trigger checklist_runs_set_updated_at
  before update on public.checklist_runs
  for each row
  execute function public.set_updated_at();

alter table public.checklist_runs enable row level security;

revoke all on table public.checklist_runs from anon, authenticated;
grant select, insert, update, delete on table public.checklist_runs
  to authenticated;

create policy "Owners can select own checklist runs"
  on public.checklist_runs
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can insert own checklist runs"
  on public.checklist_runs
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can update own checklist runs"
  on public.checklist_runs
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  )
  with check (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can delete own checklist runs"
  on public.checklist_runs
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

-- ---------------------------------------------------------------------------
-- Free-plan limits: max 1 checklist template per venue
-- ---------------------------------------------------------------------------

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  if coalesce(v_plan, 'free') <> 'free' then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception
        'Free plan limit exceeded: maximum 20 ingredients per venue';
    end if;
  elsif tg_table_name = 'recipes' then
    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 5 then
      raise exception
        'Free plan limit exceeded: maximum 5 recipes per venue';
    end if;
  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer
    into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception
        'Free plan limit exceeded: maximum 1 checklist template per venue';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists checklist_templates_enforce_free_limit
  on public.checklist_templates;

create trigger checklist_templates_enforce_free_limit
  before insert on public.checklist_templates
  for each row
  execute function public.enforce_free_limit();
-- END MIGRATION: 20250323120000_checklist_runs.sql

-- BEGIN MIGRATION: 20250324100000_free_limit_codes.sql
-- =============================================================================
-- Free-limit trigger messages use FREE_LIMIT_* codes for client gating
-- =============================================================================

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  -- paid plans: legacy `pro` and app-facing `premium`
  if coalesce(v_plan, 'free') not in ('free') then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception 'FREE_LIMIT_INGREDIENTS: maximum 20 ingredients per venue';
    end if;
  elsif tg_table_name = 'recipes' then
    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 5 then
      raise exception 'FREE_LIMIT_RECIPES: maximum 5 recipes per venue';
    end if;
  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer
    into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception 'FREE_LIMIT_TEMPLATES: maximum 1 checklist template per venue';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists checklist_templates_enforce_free_limit
  on public.checklist_templates;

create trigger checklist_templates_enforce_free_limit
  before insert on public.checklist_templates
  for each row
  execute function public.enforce_free_limit();
-- END MIGRATION: 20250324100000_free_limit_codes.sql

-- BEGIN MIGRATION: 20250325120000_stripe_billing.sql
-- =============================================================================
-- Stripe billing: profile fields + webhook idempotency
-- Plan changes must only happen via service role (webhook).
-- =============================================================================

-- Expand plan values (app uses premium; legacy pro still valid)
alter table public.profiles
  drop constraint if exists profiles_plan_check;

alter table public.profiles
  add constraint profiles_plan_check
  check (plan in ('free', 'pro', 'premium'));

alter table public.profiles
  add column if not exists stripe_customer_id text;

alter table public.profiles
  add column if not exists plan_expires_at timestamptz;

-- One Stripe customer per profile
create unique index if not exists profiles_stripe_customer_id_key
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

-- Users may read billing fields; they cannot update plan / stripe columns
-- (existing grant update is only on full_name)

-- Idempotent Stripe webhook processing (service role only)
create table if not exists public.stripe_webhook_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

alter table public.stripe_webhook_events enable row level security;

revoke all on table public.stripe_webhook_events from public, anon, authenticated;
-- END MIGRATION: 20250325120000_stripe_billing.sql

-- BEGIN MIGRATION: 20260326120000_stock.sql
-- =============================================================================
-- Stock / Trebovanje: on-hand levels + append-only movement log
-- =============================================================================

create table if not exists public.stock_levels (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  qty numeric(14, 4) not null default 0,
  min_qty numeric(14, 4) not null default 0,
  used_today numeric(14, 4) not null default 0,
  used_on date not null default ((timezone('Europe/Belgrade', now()))::date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_levels_min_qty_nonnegative check (min_qty >= 0),
  constraint stock_levels_used_today_nonnegative check (used_today >= 0),
  constraint stock_levels_venue_ingredient_unique unique (venue_id, ingredient_id)
);

create index if not exists stock_levels_venue_id_idx
  on public.stock_levels (venue_id);

create index if not exists stock_levels_ingredient_id_idx
  on public.stock_levels (ingredient_id);

create trigger stock_levels_set_updated_at
  before update on public.stock_levels
  for each row
  execute function public.set_updated_at();

alter table public.stock_levels enable row level security;

revoke all on table public.stock_levels from anon, authenticated;
grant select, insert, update, delete on table public.stock_levels to authenticated;

create policy "Owners can select venue stock levels"
  on public.stock_levels
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue stock levels"
  on public.stock_levels
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue stock levels"
  on public.stock_levels
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue stock levels"
  on public.stock_levels
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- stock_moves (append-only log; undo flags rows instead of deleting)
-- ---------------------------------------------------------------------------

create table if not exists public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  type text not null
    constraint stock_moves_type_check check (
      type in ('dopuna', 'prodaja', 'otpis', 'korekcija')
    ),
  qty_delta numeric(14, 4) not null,
  unit_cost numeric(14, 4),
  reason text,
  note text,
  sale_id uuid,
  user_id uuid references public.profiles (id) on delete set null,
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  constraint stock_moves_unit_cost_nonnegative check (
    unit_cost is null or unit_cost >= 0
  )
);

create index if not exists stock_moves_venue_id_idx
  on public.stock_moves (venue_id);

create index if not exists stock_moves_ingredient_id_idx
  on public.stock_moves (ingredient_id);

create index if not exists stock_moves_sale_id_idx
  on public.stock_moves (sale_id)
  where sale_id is not null;

create index if not exists stock_moves_created_at_idx
  on public.stock_moves (venue_id, created_at desc);

alter table public.stock_moves enable row level security;

revoke all on table public.stock_moves from anon, authenticated;
grant select, insert, update on table public.stock_moves to authenticated;

create policy "Owners can select venue stock moves"
  on public.stock_moves
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue stock moves"
  on public.stock_moves
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue stock moves"
  on public.stock_moves
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- Free plan: max 10 stock_levels rows per venue (Starter+ enforced client-side)
-- ---------------------------------------------------------------------------

create or replace function public.enforce_stock_item_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  -- Only hard-cap free; paid / starter+ skip here
  if coalesce(v_plan, 'free') not in ('free') then
    return new;
  end if;

  select count(*)::integer
  into v_count
  from public.stock_levels s
  where s.venue_id = new.venue_id;

  if v_count >= 10 then
    raise exception 'FREE_LIMIT_STOCK_ITEMS: maximum 10 stock items per venue';
  end if;

  return new;
end;
$$;

drop trigger if exists stock_levels_enforce_free_limit on public.stock_levels;

create trigger stock_levels_enforce_free_limit
  before insert on public.stock_levels
  for each row
  execute function public.enforce_stock_item_limit();
-- END MIGRATION: 20260326120000_stock.sql

-- BEGIN MIGRATION: 20260327120000_free_recipe_limit_1.sql
-- Free plan: recipes cap 5 → 1 (align with app entitlements)

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  -- paid plans: anything other than free bypasses caps
  if coalesce(v_plan, 'free') not in ('free') then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception 'FREE_LIMIT_INGREDIENTS: maximum 20 ingredients per venue';
    end if;
  elsif tg_table_name = 'recipes' then
    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception 'FREE_LIMIT_RECIPES: maximum 1 recipe per venue';
    end if;
  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer
    into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception 'FREE_LIMIT_TEMPLATES: maximum 1 checklist template per venue';
    end if;
  end if;

  return new;
end;
$$;
-- END MIGRATION: 20260327120000_free_recipe_limit_1.sql

-- BEGIN MIGRATION: 20260328120000_free_recipe_limit_5.sql
-- Free plan: recipes cap 1 → 5 (align with app entitlements)

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  select p.plan
  into v_plan
  from public.profiles p
  where p.id = v_owner_id;

  -- paid plans: anything other than free bypasses caps
  if coalesce(v_plan, 'free') not in ('free') then
    return new;
  end if;

  if tg_table_name = 'ingredients' then
    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception 'FREE_LIMIT_INGREDIENTS: maximum 20 ingredients per venue';
    end if;
  elsif tg_table_name = 'recipes' then
    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 5 then
      raise exception 'FREE_LIMIT_RECIPES: maximum 5 recipes per venue';
    end if;
  elsif tg_table_name = 'checklist_templates' then
    select count(*)::integer
    into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= 1 then
      raise exception 'FREE_LIMIT_TEMPLATES: maximum 1 checklist template per venue';
    end if;
  end if;

  return new;
end;
$$;
-- END MIGRATION: 20260328120000_free_recipe_limit_5.sql

-- BEGIN MIGRATION: 20260328120000_recipes_name_trgm.sql
-- =============================================================================
-- Recipe list search/sort indexes for server-side pagination.
-- pg_trgm speeds ILIKE '%term%' on recipes.name; venue composites help sort.
-- Idempotent. Does not change RLS or optimistic locking.
-- =============================================================================

create extension if not exists pg_trgm;

create index if not exists idx_recipes_name_trgm
  on public.recipes
  using gin (name gin_trgm_ops);

create index if not exists idx_recipes_venue_id_name
  on public.recipes (venue_id, name);

create index if not exists idx_recipes_venue_id_portions
  on public.recipes (venue_id, portions);

create index if not exists idx_recipes_venue_id_selling_price
  on public.recipes (venue_id, selling_price);
-- END MIGRATION: 20260328120000_recipes_name_trgm.sql

-- BEGIN MIGRATION: 20260329120000_stock_realtime.sql
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'stock_levels'
  ) then
    alter publication supabase_realtime add table public.stock_levels;
  end if;
end;
$$;
-- END MIGRATION: 20260329120000_stock_realtime.sql

-- BEGIN MIGRATION: 20260409120000_legal_consents.sql
-- =============================================================================
-- legal_consents: record accepted legal document versions per user
-- RLS: users may SELECT own rows; INSERT own rows (server action / authenticated)
-- No UPDATE/DELETE for clients — audit trail stays append-only from the app side
-- =============================================================================

create table if not exists public.legal_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document text not null
    constraint legal_consents_document_check
      check (document in ('terms', 'privacy', 'refund', 'marketing')),
  version text not null
    constraint legal_consents_version_not_blank check (char_length(trim(version)) > 0),
  accepted_at timestamptz not null default now(),
  constraint legal_consents_user_document_version_key unique (user_id, document, version)
);

create index if not exists legal_consents_user_id_idx
  on public.legal_consents (user_id);

create index if not exists legal_consents_user_document_accepted_idx
  on public.legal_consents (user_id, document, accepted_at desc);

alter table public.legal_consents enable row level security;
alter table public.legal_consents force row level security;

revoke all on table public.legal_consents from anon, authenticated;
grant select on table public.legal_consents to authenticated;
grant insert on table public.legal_consents to authenticated;

create policy "Users can select own legal consents"
  on public.legal_consents
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own legal consents"
  on public.legal_consents
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Signup may complete without a lasting session (email confirm). Store consent
-- versions on auth user metadata; this trigger writes audit rows as definer.
create or replace function public.record_signup_legal_consents()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_terms text;
  v_privacy text;
  v_marketing text;
begin
  v_terms := nullif(trim(coalesce(new.raw_user_meta_data ->> 'legal_terms_version', '')), '');
  v_privacy := nullif(trim(coalesce(new.raw_user_meta_data ->> 'legal_privacy_version', '')), '');
  v_marketing := nullif(trim(coalesce(new.raw_user_meta_data ->> 'legal_marketing_version', '')), '');

  if v_terms is not null then
    insert into public.legal_consents (user_id, document, version)
    values (new.id, 'terms', v_terms)
    on conflict (user_id, document, version) do nothing;
  end if;

  if v_privacy is not null then
    insert into public.legal_consents (user_id, document, version)
    values (new.id, 'privacy', v_privacy)
    on conflict (user_id, document, version) do nothing;
  end if;

  if v_marketing is not null then
    insert into public.legal_consents (user_id, document, version)
    values (new.id, 'marketing', v_marketing)
    on conflict (user_id, document, version) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_legal_consents on auth.users;

create trigger on_auth_user_legal_consents
  after insert on auth.users
  for each row
  execute function public.record_signup_legal_consents();
-- END MIGRATION: 20260409120000_legal_consents.sql

-- BEGIN MIGRATION: 20261120120000_schedule.sql
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free','starter','pro','premium','team','business'));

create table if not exists public.schedule_locations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists schedule_default_location_idx on public.schedule_locations (owner_id) where is_default;
create index if not exists schedule_locations_owner_idx on public.schedule_locations (owner_id, created_at);

create table if not exists public.schedule_employees (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.schedule_locations (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  role text not null check (length(trim(role)) between 1 and 100),
  hourly_rate_rsd numeric(10,2) check (hourly_rate_rsd >= 0 and hourly_rate_rsd <= 99999999),
  login_email text check (length(login_email) <= 254 and login_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  user_id uuid references auth.users (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (location_id, id),
  unique (location_id, login_email),
  unique (location_id, user_id)
);

create index if not exists schedule_employees_user_idx on public.schedule_employees (user_id) where active;

create table if not exists public.schedule_assignments (
  location_id uuid not null,
  employee_id uuid not null,
  date date not null check (isfinite(date)),
  code text not null check (code in ('J','P','N','D','X','O','B','G')),
  custom_start time,
  custom_end time,
  primary key (location_id, date, employee_id),
  foreign key (location_id, employee_id) references public.schedule_employees (location_id, id) on delete cascade,
  check (case when code = 'X' then
    custom_start is not null and custom_end is not null
    and custom_start < time '24:00' and custom_end < time '24:00'
    and extract(epoch from custom_start) % 1800 = 0 and extract(epoch from custom_end) % 1800 = 0
    else custom_start is null and custom_end is null end)
);

create table if not exists public.schedule_publications (
  location_id uuid not null references public.schedule_locations (id) on delete cascade,
  monday date not null check (extract(isodow from monday) = 1),
  assignments jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid not null references public.profiles (id) on delete cascade,
  primary key (location_id, monday)
);

create table if not exists public.schedule_requests (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null,
  employee_id uuid not null,
  date date not null check (isfinite(date)),
  type text not null check (type in ('slobodan','zamena','promena')),
  with_employee_id uuid check (with_employee_id <> employee_id),
  to_template_code text check (to_template_code in ('J','P','N','D')),
  source jsonb not null,
  replacement jsonb,
  note text check (length(note) <= 500),
  status text not null default 'novo' check (status in ('novo','odobreno','odbijeno')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  foreign key (location_id, employee_id) references public.schedule_employees (location_id, id) on delete cascade,
  foreign key (location_id, with_employee_id) references public.schedule_employees (location_id, id) on delete cascade,
  check ((type = 'zamena') = (with_employee_id is not null)),
  check ((type = 'promena') = (to_template_code is not null))
);

create index if not exists schedule_requests_week_idx on public.schedule_requests (location_id, date, created_at desc);
create unique index if not exists schedule_pending_requests_idx on public.schedule_requests (location_id, date, employee_id) where status = 'novo';

create table if not exists public.schedule_notifications (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null,
  employee_id uuid not null,
  monday date not null,
  kind text not null check (kind in ('published','odobreno','odbijeno')),
  created_at timestamptz not null default now(),
  foreign key (location_id, employee_id) references public.schedule_employees (location_id, id) on delete cascade
);

create index if not exists schedule_notifications_member_idx on public.schedule_notifications (location_id, employee_id, created_at desc);

create table if not exists public.schedule_share_links (
  token uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.schedule_locations (id) on delete cascade,
  monday date not null check (extract(isodow from monday) = 1),
  preview jsonb not null,
  created_at timestamptz not null default now(),
  unique (location_id, monday)
);

create table if not exists public.schedule_copy_undos (
  token uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.schedule_locations (id) on delete cascade,
  monday date not null,
  previous jsonb not null,
  copied jsonb not null,
  expires_at timestamptz not null default now() + interval '10 minutes',
  unique (location_id, monday)
);

alter table public.schedule_locations enable row level security;
alter table public.schedule_employees enable row level security;
alter table public.schedule_assignments enable row level security;
alter table public.schedule_publications enable row level security;
alter table public.schedule_requests enable row level security;
alter table public.schedule_notifications enable row level security;
alter table public.schedule_share_links enable row level security;
alter table public.schedule_copy_undos enable row level security;

revoke all on public.schedule_locations, public.schedule_employees, public.schedule_assignments,
  public.schedule_publications, public.schedule_requests, public.schedule_notifications,
  public.schedule_share_links, public.schedule_copy_undos from public, anon, authenticated;

-- public_schedule_shares (created by a later migration) depends on schedule_rank;
-- it is recreated by that migration, so drop it here to allow the drop.
drop view if exists public.public_schedule_shares;
drop function if exists public.schedule_rank(uuid);
create function public.schedule_rank(p_owner uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce((select case
    when p.plan_expires_at < now() then 0
    when p.plan = 'business' then 4
    when p.plan = 'team' then 3
    when p.plan in ('pro', 'premium') then 2
    when p.plan = 'starter' then 1
    else 0 end from public.profiles p where p.id = p_owner), 0);
$$;

drop function if exists public.schedule_scope(uuid, boolean);
create function public.schedule_scope(p_location uuid, p_initialize boolean)
returns table (location_id uuid, account_id uuid, name text, plan_rank integer, member_id uuid)
language plpgsql set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  viewer_rank integer := public.schedule_rank(viewer);
begin
  if viewer is null then return; end if;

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

  return query select l.id, l.owner_id, l.name, public.schedule_rank(l.owner_id), e.id
    from public.schedule_employees e
    join public.schedule_locations l on l.id = e.location_id
    where e.user_id = viewer and e.active and l.owner_id <> viewer
      and (p_location is null or l.id = p_location)
      and public.schedule_rank(l.owner_id) >= case when l.is_default then 3 else 4 end
    order by e.created_at, e.id limit 1;
  if found then return; end if;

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

drop function if exists public.schedule_shifts(uuid, date, date, uuid[]);
create function public.schedule_shifts(p_location uuid, p_from date, p_until date, p_employees uuid[])
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(a) - 'location_id' order by a.date, a.employee_id), '[]'::jsonb)
  from public.schedule_assignments a
  where a.location_id = p_location and a.date >= p_from and a.date < p_until
    and (p_employees is null or a.employee_id = any(p_employees));
$$;

drop function if exists public.schedule_staff(uuid, integer);
create function public.schedule_staff(p_location uuid, p_limit integer default null)
returns setof public.schedule_employees language sql stable set search_path = '' as $$
  select e.* from public.schedule_employees e
  where e.location_id = p_location and e.active order by e.created_at, e.id limit p_limit;
$$;

drop function if exists public.schedule_preview(uuid, date);
create function public.schedule_preview(p_location uuid, p_week date)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('venueName',l.name,'monday',p_week,
    'employees',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'full_name',
      case when cardinality(parts.names) > 1 then parts.names[1] || ' ' || left(parts.names[cardinality(parts.names)],1) || '.'
      else parts.names[1] end) order by e.created_at,e.id),'[]'::jsonb)
      from public.schedule_staff(l.id) e
      cross join lateral (select regexp_split_to_array(trim(e.full_name),'\s+') as names) parts),
    'assignments',public.schedule_shifts(l.id,p_week,p_week+7,array(select e.id from public.schedule_staff(l.id) e)))
  from public.schedule_locations l where l.id=p_location;
$$;

drop function if exists public.schedule_load(uuid, date);
create function public.schedule_load(p_location uuid default null, p_week date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  scope record;
  today date := timezone('Europe/Belgrade', now())::date;
  selected_monday date;
  staff_ids uuid[];
  publication jsonb;
  published_assignments jsonb;
begin
  select * into scope from public.schedule_scope(p_location, true);
  if not found then return null; end if;
  selected_monday := date_trunc('week', case when scope.plan_rank = 0 or p_week is null or not isfinite(p_week)
    then today else p_week end)::date;

  if scope.member_id is not null then
    staff_ids := array[scope.member_id];
  else
    staff_ids := array(select e.id from public.schedule_staff(scope.location_id,
      case when scope.plan_rank = 0 then 3 end) e);
  end if;

  select jsonb_build_object('publishedAt', p.published_at, 'publisherName', profile.full_name), p.assignments
    into publication, published_assignments
    from public.schedule_publications p join public.profiles profile on profile.id = p.published_by
    where p.location_id = scope.location_id and p.monday = selected_monday;

  return jsonb_build_object(
    'mode', case when scope.member_id is null then 'owner' else 'employee' end,
    'plan', (array['free','starter','pro','team','business'])[scope.plan_rank + 1],
    'venue', jsonb_build_object('id',scope.location_id,'name',scope.name),
    'today', today, 'monday', selected_monday, 'publication', publication,
    'locations', case when scope.member_id is null and scope.plan_rank = 4 then
      (select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'employeeCount',
        (select count(*) from public.schedule_staff(l.id))) order by l.is_default desc,l.created_at,l.id)
        from public.schedule_locations l where l.owner_id=scope.account_id) else '[]'::jsonb end,
    'employees', (select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'full_name',e.full_name,'role',e.role,
      'hourly_rate_rsd',case when scope.member_id is null and scope.plan_rank >= 2 then e.hourly_rate_rsd end,
      'login_email',case when scope.member_id is null and scope.plan_rank >= 3 then e.login_email end)
      order by e.created_at,e.id), '[]'::jsonb) from public.schedule_employees e where e.id=any(staff_ids)),
    'assignments', case when scope.member_id is null then
      public.schedule_shifts(scope.location_id,selected_monday,selected_monday+7,staff_ids) else (
        select coalesce(jsonb_agg(a order by a->>'date'),'[]'::jsonb) from jsonb_array_elements(published_assignments) a
        where (a->>'employee_id')::uuid = scope.member_id
      ) end,
    'publishedAssignments', case when scope.member_id is null and scope.plan_rank >= 3 then
      coalesce(published_assignments,'[]'::jsonb) end,
    'requests', case when scope.plan_rank >= 3 then (select coalesce(jsonb_agg(
      (to_jsonb(r) - 'location_id' - 'replacement' - 'decided_by') || jsonb_build_object(
        'employee_name',e.full_name,'with_employee_name',w.full_name) order by r.created_at desc),'[]'::jsonb)
      from public.schedule_requests r join public.schedule_employees e on e.id=r.employee_id
      left join public.schedule_employees w on w.id=r.with_employee_id
      where r.location_id=scope.location_id and r.date >= selected_monday and r.date < selected_monday+7
        and r.employee_id=any(staff_ids)) else '[]'::jsonb end,
    'coworkers', case when scope.member_id is not null and publication is not null then
      (select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'full_name',e.full_name) order by e.full_name),'[]'::jsonb)
        from public.schedule_staff(scope.location_id) e where e.id <> scope.member_id) else '[]'::jsonb end,
    'notifications', case when scope.member_id is not null then
      (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc),'[]'::jsonb) from (
        select id,kind,monday,created_at from public.schedule_notifications inbox
        where inbox.location_id=scope.location_id and inbox.employee_id=scope.member_id
        order by inbox.created_at desc,inbox.id limit 10
      ) n)
      else '[]'::jsonb end
  );
end;
$$;

drop function if exists public.schedule_put(uuid, uuid, date, jsonb);
create function public.schedule_put(p_location uuid, p_employee uuid, p_date date, p_data jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  if p_data->>'code' is null then
    delete from public.schedule_assignments a
      where a.location_id=p_location and a.employee_id=p_employee and a.date=p_date;
  else
    insert into public.schedule_assignments (location_id,employee_id,date,code,custom_start,custom_end)
    values (p_location,p_employee,p_date,p_data->>'code',(p_data->>'custom_start')::time,(p_data->>'custom_end')::time)
    on conflict (location_id,date,employee_id) do update set code=excluded.code,
      custom_start=excluded.custom_start, custom_end=excluded.custom_end;
  end if;
end;
$$;

drop function if exists public.schedule_command(text, uuid, date, jsonb);
create function public.schedule_command(p_action text, p_location uuid, p_week date, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  scope record;
  today date := timezone('Europe/Belgrade',now())::date;
  selected_monday date := date_trunc('week',p_week)::date;
  employee uuid;
  other_employee uuid;
  linked_email text;
  linked_user uuid;
  day date;
  result_id uuid;
  before_shifts jsonb;
  after_shifts jsonb;
  source_shift jsonb;
  other_shift jsonb;
  published_assignments jsonb;
  shared_preview jsonb;
  pending public.schedule_requests%rowtype;
  undo public.schedule_copy_undos%rowtype;
  decision text;
  notified integer := 0;
begin
  select * into scope from public.schedule_scope(p_location, false);
  if not found or scope.location_id is distinct from p_location or p_week is null or not isfinite(p_week)
    or (scope.plan_rank=0 and selected_monday <> date_trunc('week',today)::date)
    or (scope.member_id is not null and p_action <> 'request')
  then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;

  -- Serialize mutations per location for the Free limit, swaps, and copy/undo.
  perform 1 from public.schedule_locations l where l.id=scope.location_id for update;

  case p_action
  when 'location' then
    if scope.plan_rank < 4 then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    insert into public.schedule_locations (owner_id,name) values (scope.account_id,trim(p_payload->>'name')) returning id into result_id;

  when 'employee' then
    employee := (p_payload->>'id')::uuid;
    linked_email := case when scope.plan_rank >= 3 then nullif(lower(trim(p_payload->>'login_email')),'') end;
    if linked_email is not null then
      select e.user_id into linked_user from public.schedule_employees e
        where e.location_id=p_location and e.id=employee and e.login_email=linked_email;
      if linked_user is null then
        select u.id into linked_user from auth.users u
          where lower(u.email)=linked_email and u.email_confirmed_at is not null;
        if not found then raise exception 'SCHEDULE_LOGIN_MISSING'; end if;
      end if;
    end if;
    if employee is null then
      if scope.plan_rank = 0 and (select count(*) from public.schedule_staff(p_location,3)) = 3
        then raise exception 'SCHEDULE_EMPLOYEE_LIMIT'; end if;
      insert into public.schedule_employees (location_id,full_name,role,hourly_rate_rsd,login_email,user_id)
      values (p_location,trim(p_payload->>'full_name'),trim(p_payload->>'role'),
        case when scope.plan_rank >= 2 then (p_payload->>'hourly_rate_rsd')::numeric end,linked_email,linked_user) returning id into result_id;
    else
      if not exists (select from public.schedule_staff(p_location,case when scope.plan_rank=0 then 3 end) e where e.id=employee)
        then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
      update public.schedule_employees e set full_name=trim(p_payload->>'full_name'), role=trim(p_payload->>'role'),
        hourly_rate_rsd=case when scope.plan_rank >=2 then (p_payload->>'hourly_rate_rsd')::numeric else e.hourly_rate_rsd end,
        login_email=case when scope.plan_rank >=3 then linked_email else e.login_email end,
        user_id=case when scope.plan_rank >=3 then linked_user else e.user_id end
      where e.location_id=p_location and e.id=employee returning e.id into result_id;
    end if;

  when 'assignment' then
    employee := (p_payload->>'employee_id')::uuid;
    day := (p_payload->>'date')::date;
    if day is null or day < selected_monday or day >= selected_monday+7 or not exists (
      select from public.schedule_staff(p_location,case when scope.plan_rank=0 then 3 end) e where e.id=employee
    ) then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    perform public.schedule_put(p_location,employee,day,p_payload);

  when 'publish' then
    insert into public.schedule_publications (location_id,monday,published_by,assignments)
    values (p_location,selected_monday,auth.uid(),public.schedule_shifts(p_location,selected_monday,selected_monday+7,null))
    on conflict on constraint schedule_publications_pkey do update
      set published_at=now(), published_by=excluded.published_by, assignments=excluded.assignments;
    if scope.plan_rank >= 3 then
      insert into public.schedule_notifications (location_id,employee_id,monday,kind)
      select p_location,e.id,selected_monday,'published' from public.schedule_staff(p_location) e
      where e.user_id <> auth.uid();
      get diagnostics notified = row_count;
    end if;
    return jsonb_build_object('notified',notified);

  when 'copy' then
    if scope.plan_rank < 1 then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    before_shifts := public.schedule_shifts(p_location,selected_monday,selected_monday+7,null);
    delete from public.schedule_assignments a where a.location_id=p_location and a.date >= selected_monday and a.date < selected_monday+7;
    insert into public.schedule_assignments (location_id,employee_id,date,code,custom_start,custom_end)
    select p_location,a.employee_id,a.date+7,a.code,a.custom_start,a.custom_end from public.schedule_assignments a
      join public.schedule_employees e on e.location_id=a.location_id and e.id=a.employee_id and e.active
      where a.location_id=p_location and a.date >= selected_monday-7 and a.date < selected_monday;
    after_shifts := public.schedule_shifts(p_location,selected_monday,selected_monday+7,null);
    insert into public.schedule_copy_undos (location_id,monday,previous,copied)
      values (p_location,selected_monday,before_shifts,after_shifts)
      on conflict on constraint schedule_copy_undos_location_id_monday_key do update
      set token=gen_random_uuid(), previous=excluded.previous, copied=excluded.copied, expires_at=excluded.expires_at
      returning token into result_id;
    return jsonb_build_object('token',result_id);

  when 'undo' then
    if scope.plan_rank < 1 then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    select u.* into undo from public.schedule_copy_undos u
      where u.token=(p_payload->>'token')::uuid and u.location_id=p_location and u.monday=selected_monday and u.expires_at>=now();
    if not found or public.schedule_shifts(p_location,selected_monday,selected_monday+7,null) <> undo.copied
      then raise exception 'SCHEDULE_STALE'; end if;
    delete from public.schedule_assignments a where a.location_id=p_location and a.date >= selected_monday and a.date < selected_monday+7;
    insert into public.schedule_assignments (location_id,employee_id,date,code,custom_start,custom_end)
    select p_location,a.employee_id,a.date,a.code,a.custom_start,a.custom_end
    from jsonb_to_recordset(undo.previous) as a(employee_id uuid,date date,code text,custom_start time,custom_end time);
    delete from public.schedule_copy_undos u where u.token=undo.token;

  when 'share' then
    if scope.plan_rank < 1 then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    shared_preview := public.schedule_preview(p_location,selected_monday);
    insert into public.schedule_share_links (location_id,monday,preview) values (p_location,selected_monday,shared_preview)
      on conflict on constraint schedule_share_links_location_id_monday_key do update set preview=excluded.preview
      returning token into result_id;
    return jsonb_build_object('token',result_id,'preview',shared_preview);

  when 'request' then
    day := (p_payload->>'date')::date;
    other_employee := (p_payload->>'with_employee_id')::uuid;
    select p.assignments into published_assignments from public.schedule_publications p
      where p.location_id=p_location and p.monday=selected_monday;
    if scope.member_id is null or day is null or day < greatest(today,selected_monday) or day >= selected_monday+7
      or p_payload->>'type' not in ('slobodan','zamena','promena')
      or published_assignments is null
      then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    select a into source_shift from jsonb_array_elements(published_assignments) a
      where (a->>'employee_id')::uuid=scope.member_id and (a->>'date')::date=day and a->>'code' in ('J','P','N','D','X');
    if not found then raise exception 'SCHEDULE_STALE'; end if;
    if other_employee is not null then
      if not exists (select from public.schedule_staff(p_location) e where e.id=other_employee and e.id<>scope.member_id)
        then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
      select a into other_shift from jsonb_array_elements(published_assignments) a
        where (a->>'employee_id')::uuid=other_employee and (a->>'date')::date=day;
    end if;
    insert into public.schedule_requests (location_id,employee_id,date,type,with_employee_id,to_template_code,note,source,replacement)
    values (p_location,scope.member_id,day,p_payload->>'type',other_employee,p_payload->>'to_template_code',
      nullif(trim(p_payload->>'note'),''),source_shift,other_shift) returning id into result_id;

  when 'decide' then
    decision := p_payload->>'status';
    if scope.plan_rank < 3 or decision is null or decision not in ('odobreno','odbijeno')
      then raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501'; end if;
    select r.* into pending from public.schedule_requests r
      where r.id=(p_payload->>'id')::uuid and r.location_id=p_location and r.status='novo'
        and r.date >= selected_monday and r.date < selected_monday+7;
    if not found then raise exception 'SCHEDULE_STALE'; end if;
    if decision='odobreno' then
      select to_jsonb(a)-'location_id' into source_shift from public.schedule_assignments a
        where a.location_id=p_location and a.date=pending.date and a.employee_id=pending.employee_id;
      if source_shift is distinct from pending.source then raise exception 'SCHEDULE_STALE'; end if;
      case pending.type
      when 'slobodan' then perform public.schedule_put(p_location,pending.employee_id,pending.date,'{"code":"O"}');
      when 'promena' then perform public.schedule_put(p_location,pending.employee_id,pending.date,
        jsonb_build_object('code',pending.to_template_code));
      when 'zamena' then
        select to_jsonb(a)-'location_id' into other_shift from public.schedule_assignments a
          where a.location_id=p_location and a.date=pending.date and a.employee_id=pending.with_employee_id;
        if other_shift is distinct from pending.replacement then raise exception 'SCHEDULE_STALE'; end if;
        perform public.schedule_put(p_location,pending.employee_id,pending.date,coalesce(other_shift,'{"code":"O"}'));
        perform public.schedule_put(p_location,pending.with_employee_id,pending.date,source_shift);
      end case;
      -- Apply the approved cells to the published week without exposing unrelated drafts.
      update public.schedule_publications p set assignments = (
        select coalesce(jsonb_agg(a),'[]'::jsonb) from jsonb_array_elements(p.assignments) a
        where (a->>'date')::date <> pending.date or (a->>'employee_id')::uuid <> all(
          array_remove(array[pending.employee_id,pending.with_employee_id],null)
        )
      ) || public.schedule_shifts(p_location,pending.date,pending.date+1,
        array_remove(array[pending.employee_id,pending.with_employee_id],null))
      where p.location_id=p_location and p.monday=selected_monday;
    end if;
    update public.schedule_requests r set status=decision,decided_at=now(),decided_by=auth.uid() where r.id=pending.id;
    insert into public.schedule_notifications (location_id,employee_id,monday,kind)
    values (p_location,pending.employee_id,selected_monday,decision);

  else raise exception 'SCHEDULE_FORBIDDEN' using errcode='42501';
  end case;
  return jsonb_build_object('id',result_id);
end;
$$;

drop function if exists public.schedule_report(uuid, date);
create function public.schedule_report(p_location uuid,p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  scope record;
  month_start date := date_trunc('month',p_month)::date;
  next_month date := (month_start + interval '1 month')::date;
begin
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

drop function if exists public.schedule_public(uuid);
create function public.schedule_public(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select s.preview
  from public.schedule_share_links s join public.schedule_locations l on l.id=s.location_id
  where s.token=p_token and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

revoke all on function public.schedule_rank(uuid),public.schedule_scope(uuid,boolean),
  public.schedule_shifts(uuid,date,date,uuid[]),public.schedule_staff(uuid,integer),
  public.schedule_preview(uuid,date),public.schedule_put(uuid,uuid,date,jsonb),public.schedule_load(uuid,date),
  public.schedule_command(text,uuid,date,jsonb),public.schedule_report(uuid,date),public.schedule_public(uuid)
  from public, anon, authenticated;

grant execute on function public.schedule_load(uuid,date),public.schedule_command(text,uuid,date,jsonb),
  public.schedule_report(uuid,date) to authenticated;
grant execute on function public.schedule_public(uuid) to anon, authenticated;
-- END MIGRATION: 20261120120000_schedule.sql

-- BEGIN MIGRATION: 20261120120100_schedule_starter.sql
create or replace function public.schedule_scope(p_location uuid, p_initialize boolean)
returns table (location_id uuid, account_id uuid, name text, plan_rank integer, member_id uuid)
language plpgsql set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  viewer_rank integer := public.schedule_rank(viewer);
begin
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
-- END MIGRATION: 20261120120100_schedule_starter.sql

-- BEGIN MIGRATION: 20261121120000_ensure_row_level_security.sql
-- =============================================================================
-- Ensure Row Level Security on every public table.
-- Idempotent hardening: ENABLE + FORCE RLS, revoke broad grants, (re)create
-- owner/membership policies. Do not edit older migrations — apply this one.
--
-- Public share path for /r/[token] is schedule_public(token) only (safe preview
-- JSON). Base share tables stay locked; never grant anon SELECT on full rows.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper: venue ownership (security definer avoids RLS recursion)
-- ---------------------------------------------------------------------------

create or replace function public.is_venue_owner(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.venues v
    where v.id = p_venue_id
      and v.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_venue_owner(uuid) from public;
grant execute on function public.is_venue_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name) on table public.profiles to authenticated;

drop policy if exists "Users can select own profile" on public.profiles;
drop policy if exists "Users can update own full_name" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can delete own profile" on public.profiles;

create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can update own full_name"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No insert/delete for authenticated: signup trigger + service role only.

-- ---------------------------------------------------------------------------
-- venues
-- ---------------------------------------------------------------------------

alter table public.venues enable row level security;
alter table public.venues force row level security;

revoke all on table public.venues from public, anon, authenticated;
grant select, insert, update, delete on table public.venues to authenticated;

drop policy if exists "Owners can select own venues" on public.venues;
drop policy if exists "Owners can insert own venues" on public.venues;
drop policy if exists "Owners can update own venues" on public.venues;
drop policy if exists "Owners can delete own venues" on public.venues;

create policy "Owners can select own venues"
  on public.venues
  for select
  to authenticated
  using (auth.uid() = owner_id);

create policy "Owners can insert own venues"
  on public.venues
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners can update own venues"
  on public.venues
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Owners can delete own venues"
  on public.venues
  for delete
  to authenticated
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- ingredients
-- ---------------------------------------------------------------------------

alter table public.ingredients enable row level security;
alter table public.ingredients force row level security;

revoke all on table public.ingredients from public, anon, authenticated;
grant select, insert, update, delete on table public.ingredients to authenticated;

drop policy if exists "Owners can select venue ingredients" on public.ingredients;
drop policy if exists "Owners can insert venue ingredients" on public.ingredients;
drop policy if exists "Owners can update venue ingredients" on public.ingredients;
drop policy if exists "Owners can delete venue ingredients" on public.ingredients;

create policy "Owners can select venue ingredients"
  on public.ingredients
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue ingredients"
  on public.ingredients
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue ingredients"
  on public.ingredients
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue ingredients"
  on public.ingredients
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- ingredient_price_history
-- ---------------------------------------------------------------------------

alter table public.ingredient_price_history enable row level security;
alter table public.ingredient_price_history force row level security;

revoke all on table public.ingredient_price_history from public, anon, authenticated;
grant select, insert, update, delete on table public.ingredient_price_history
  to authenticated;

drop policy if exists "Owners can select ingredient price history"
  on public.ingredient_price_history;
drop policy if exists "Owners can insert ingredient price history"
  on public.ingredient_price_history;
drop policy if exists "Owners can update ingredient price history"
  on public.ingredient_price_history;
drop policy if exists "Owners can delete ingredient price history"
  on public.ingredient_price_history;

create policy "Owners can select ingredient price history"
  on public.ingredient_price_history
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can insert ingredient price history"
  on public.ingredient_price_history
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can update ingredient price history"
  on public.ingredient_price_history
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  )
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

create policy "Owners can delete ingredient price history"
  on public.ingredient_price_history
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_venue_owner(i.venue_id)
    )
  );

-- ---------------------------------------------------------------------------
-- recipes
-- ---------------------------------------------------------------------------

alter table public.recipes enable row level security;
alter table public.recipes force row level security;

revoke all on table public.recipes from public, anon, authenticated;
grant select, insert, update, delete on table public.recipes to authenticated;

drop policy if exists "Owners can select venue recipes" on public.recipes;
drop policy if exists "Owners can insert venue recipes" on public.recipes;
drop policy if exists "Owners can update venue recipes" on public.recipes;
drop policy if exists "Owners can delete venue recipes" on public.recipes;

create policy "Owners can select venue recipes"
  on public.recipes
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue recipes"
  on public.recipes
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue recipes"
  on public.recipes
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue recipes"
  on public.recipes
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- recipe_items
-- ---------------------------------------------------------------------------

alter table public.recipe_items enable row level security;
alter table public.recipe_items force row level security;

revoke all on table public.recipe_items from public, anon, authenticated;
grant select, insert, update, delete on table public.recipe_items to authenticated;

drop policy if exists "Owners can select recipe items" on public.recipe_items;
drop policy if exists "Owners can insert recipe items" on public.recipe_items;
drop policy if exists "Owners can update recipe items" on public.recipe_items;
drop policy if exists "Owners can delete recipe items" on public.recipe_items;

create policy "Owners can select recipe items"
  on public.recipe_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can insert recipe items"
  on public.recipe_items
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can update recipe items"
  on public.recipe_items
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  )
  with check (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

create policy "Owners can delete recipe items"
  on public.recipe_items
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and public.is_venue_owner(r.venue_id)
    )
  );

-- ---------------------------------------------------------------------------
-- checklist_templates
-- ---------------------------------------------------------------------------

alter table public.checklist_templates enable row level security;
alter table public.checklist_templates force row level security;

revoke all on table public.checklist_templates from public, anon, authenticated;
grant select, insert, update, delete on table public.checklist_templates
  to authenticated;

drop policy if exists "Owners can select venue checklist templates"
  on public.checklist_templates;
drop policy if exists "Owners can insert venue checklist templates"
  on public.checklist_templates;
drop policy if exists "Owners can update venue checklist templates"
  on public.checklist_templates;
drop policy if exists "Owners can delete venue checklist templates"
  on public.checklist_templates;

create policy "Owners can select venue checklist templates"
  on public.checklist_templates
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue checklist templates"
  on public.checklist_templates
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue checklist templates"
  on public.checklist_templates
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue checklist templates"
  on public.checklist_templates
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- checklist_runs (own rows + venue ownership)
-- ---------------------------------------------------------------------------

alter table public.checklist_runs enable row level security;
alter table public.checklist_runs force row level security;

revoke all on table public.checklist_runs from public, anon, authenticated;
grant select, insert, update, delete on table public.checklist_runs
  to authenticated;

drop policy if exists "Owners can select own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can insert own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can update own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can delete own checklist runs" on public.checklist_runs;

create policy "Owners can select own checklist runs"
  on public.checklist_runs
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can insert own checklist runs"
  on public.checklist_runs
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can update own checklist runs"
  on public.checklist_runs
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  )
  with check (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can delete own checklist runs"
  on public.checklist_runs
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_venue_owner(venue_id)
  );

-- ---------------------------------------------------------------------------
-- stock_levels
-- ---------------------------------------------------------------------------

alter table public.stock_levels enable row level security;
alter table public.stock_levels force row level security;

revoke all on table public.stock_levels from public, anon, authenticated;
grant select, insert, update, delete on table public.stock_levels to authenticated;

drop policy if exists "Owners can select venue stock levels" on public.stock_levels;
drop policy if exists "Owners can insert venue stock levels" on public.stock_levels;
drop policy if exists "Owners can update venue stock levels" on public.stock_levels;
drop policy if exists "Owners can delete venue stock levels" on public.stock_levels;

create policy "Owners can select venue stock levels"
  on public.stock_levels
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue stock levels"
  on public.stock_levels
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue stock levels"
  on public.stock_levels
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

create policy "Owners can delete venue stock levels"
  on public.stock_levels
  for delete
  to authenticated
  using (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- stock_moves (append-only: no delete grant)
-- ---------------------------------------------------------------------------

alter table public.stock_moves enable row level security;
alter table public.stock_moves force row level security;

revoke all on table public.stock_moves from public, anon, authenticated;
grant select, insert, update on table public.stock_moves to authenticated;

drop policy if exists "Owners can select venue stock moves" on public.stock_moves;
drop policy if exists "Owners can insert venue stock moves" on public.stock_moves;
drop policy if exists "Owners can update venue stock moves" on public.stock_moves;
drop policy if exists "Owners can delete venue stock moves" on public.stock_moves;

create policy "Owners can select venue stock moves"
  on public.stock_moves
  for select
  to authenticated
  using (public.is_venue_owner(venue_id));

create policy "Owners can insert venue stock moves"
  on public.stock_moves
  for insert
  to authenticated
  with check (public.is_venue_owner(venue_id));

create policy "Owners can update venue stock moves"
  on public.stock_moves
  for update
  to authenticated
  using (public.is_venue_owner(venue_id))
  with check (public.is_venue_owner(venue_id));

-- ---------------------------------------------------------------------------
-- stripe_webhook_events (service role / bypassrls only — no client access)
-- ---------------------------------------------------------------------------

alter table public.stripe_webhook_events enable row level security;
alter table public.stripe_webhook_events force row level security;

revoke all on table public.stripe_webhook_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Schedule domain
-- Access is via security-definer RPCs (schedule_load / schedule_command /
-- schedule_report / schedule_public). Tables stay ungranted to anon &
-- authenticated. RLS + FORCE still deny any accidental direct grants.
-- Membership: location owner_id = auth.uid(), or active employee.user_id.
-- ---------------------------------------------------------------------------

alter table public.schedule_locations enable row level security;
alter table public.schedule_employees enable row level security;
alter table public.schedule_assignments enable row level security;
alter table public.schedule_publications enable row level security;
alter table public.schedule_requests enable row level security;
alter table public.schedule_notifications enable row level security;
alter table public.schedule_share_links enable row level security;
alter table public.schedule_copy_undos enable row level security;

alter table public.schedule_locations force row level security;
alter table public.schedule_employees force row level security;
alter table public.schedule_assignments force row level security;
alter table public.schedule_publications force row level security;
alter table public.schedule_requests force row level security;
alter table public.schedule_notifications force row level security;
alter table public.schedule_share_links force row level security;
alter table public.schedule_copy_undos force row level security;

revoke all on table public.schedule_locations from public, anon, authenticated;
revoke all on table public.schedule_employees from public, anon, authenticated;
revoke all on table public.schedule_assignments from public, anon, authenticated;
revoke all on table public.schedule_publications from public, anon, authenticated;
revoke all on table public.schedule_requests from public, anon, authenticated;
revoke all on table public.schedule_notifications from public, anon, authenticated;
revoke all on table public.schedule_share_links from public, anon, authenticated;
revoke all on table public.schedule_copy_undos from public, anon, authenticated;

-- Owner / member policies (defense in depth if grants are ever added later)

drop policy if exists "Schedule location owners manage" on public.schedule_locations;
drop policy if exists "Schedule location members select" on public.schedule_locations;

create policy "Schedule location owners manage"
  on public.schedule_locations
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Schedule location members select"
  on public.schedule_locations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = id
        and e.user_id = auth.uid()
        and e.active
    )
  );

drop policy if exists "Schedule employees owner all" on public.schedule_employees;
drop policy if exists "Schedule employees self select" on public.schedule_employees;

create policy "Schedule employees owner all"
  on public.schedule_employees
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule employees self select"
  on public.schedule_employees
  for select
  to authenticated
  using (user_id = auth.uid() and active);

drop policy if exists "Schedule assignments owner all" on public.schedule_assignments;
drop policy if exists "Schedule assignments member select" on public.schedule_assignments;

create policy "Schedule assignments owner all"
  on public.schedule_assignments
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule assignments member select"
  on public.schedule_assignments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_assignments.location_id
        and e.id = schedule_assignments.employee_id
        and e.user_id = auth.uid()
        and e.active
    )
  );

drop policy if exists "Schedule publications owner all" on public.schedule_publications;
drop policy if exists "Schedule publications member select" on public.schedule_publications;

create policy "Schedule publications owner all"
  on public.schedule_publications
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule publications member select"
  on public.schedule_publications
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_publications.location_id
        and e.user_id = auth.uid()
        and e.active
    )
  );

drop policy if exists "Schedule requests owner all" on public.schedule_requests;
drop policy if exists "Schedule requests member select insert" on public.schedule_requests;

create policy "Schedule requests owner all"
  on public.schedule_requests
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule requests member select insert"
  on public.schedule_requests
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_requests.location_id
        and e.id = schedule_requests.employee_id
        and e.user_id = auth.uid()
        and e.active
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_requests.location_id
        and e.id = schedule_requests.employee_id
        and e.user_id = auth.uid()
        and e.active
    )
  );

drop policy if exists "Schedule notifications owner all" on public.schedule_notifications;
drop policy if exists "Schedule notifications member select delete"
  on public.schedule_notifications;

create policy "Schedule notifications owner all"
  on public.schedule_notifications
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule notifications member select delete"
  on public.schedule_notifications
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_notifications.location_id
        and e.id = schedule_notifications.employee_id
        and e.user_id = auth.uid()
        and e.active
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_employees e
      where e.location_id = schedule_notifications.location_id
        and e.id = schedule_notifications.employee_id
        and e.user_id = auth.uid()
        and e.active
    )
  );

-- Share links + copy undos: owners only at table level. Public read is NOT
-- granted here — use schedule_public(token) / public_schedule_shares view.
drop policy if exists "Schedule share links owner all" on public.schedule_share_links;
drop policy if exists "Schedule copy undos owner all" on public.schedule_copy_undos;

create policy "Schedule share links owner all"
  on public.schedule_share_links
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

create policy "Schedule copy undos owner all"
  on public.schedule_copy_undos
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Public share for /r/[token]: safe columns only (token + preview payload).
-- Never expose location_id or other internals via anon table grants.
-- ---------------------------------------------------------------------------

-- Safe-column projection (token + preview only). Not granted to anon/authenticated.
create or replace view public.public_schedule_shares
with (security_invoker = false)
as
select
  s.token,
  s.monday,
  s.preview
from public.schedule_share_links s
join public.schedule_locations l on l.id = s.location_id
where public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;

revoke all on table public.public_schedule_shares from public, anon, authenticated;

-- /r/[token] entry point: returns preview JSON only for a known token.
-- Does not expose location_id or other share-link internals.
create or replace function public.schedule_public(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.preview
  from public.schedule_share_links s
  join public.schedule_locations l on l.id = s.location_id
  where s.token = p_token
    and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

revoke all on function public.schedule_public(uuid) from public;
grant execute on function public.schedule_public(uuid) to anon, authenticated;

-- Keep authenticated schedule RPCs callable; internal helpers stay revoked.
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;
revoke all on function public.schedule_scope(uuid, boolean) from public, anon, authenticated;
revoke all on function public.schedule_shifts(uuid, date, date, uuid[])
  from public, anon, authenticated;
revoke all on function public.schedule_staff(uuid, integer) from public, anon, authenticated;
revoke all on function public.schedule_preview(uuid, date) from public, anon, authenticated;
revoke all on function public.schedule_put(uuid, uuid, date, jsonb)
  from public, anon, authenticated;

grant execute on function public.schedule_load(uuid, date) to authenticated;
grant execute on function public.schedule_command(text, uuid, date, jsonb)
  to authenticated;
grant execute on function public.schedule_report(uuid, date) to authenticated;
-- END MIGRATION: 20261121120000_ensure_row_level_security.sql

-- BEGIN MIGRATION: 20261128_pilot_access.sql
-- Phase 3: Pilot program
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pilot_requested_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS public.pilot_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'pro',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NULL,
  note text NULL
);

ALTER TABLE public.pilot_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pilot_access_owner_read" ON public.pilot_access
  FOR SELECT USING (auth.uid() = user_id);

-- Only service_role can write (manual grants by Ivan)
-- No INSERT/UPDATE/DELETE policy for authenticated users

-- Effective plan logic note: paid subscription always wins over pilot.
-- Manual grant example:
-- INSERT INTO public.pilot_access (user_id, note) VALUES ('<uuid>', 'Pilot approved 2026-11-28');
-- END MIGRATION: 20261128_pilot_access.sql

-- BEGIN MIGRATION: 20261201120000_enforce_plan_limits.sql
-- =============================================================================
-- Server-side plan limits (defense in depth for direct REST inserts).
-- Messages use LIMIT_REACHED:<FREE_LIMIT_*> so the app can open the upsell sheet.
-- Plan is always read from profiles (owner of the venue), never from the client.
-- Expired paid plans (plan_expires_at < now()) are treated as free.
-- =============================================================================

create or replace function public.effective_owner_plan(p_owner_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p.plan is null then 'free'
    when p.plan in ('pro', 'premium', 'starter', 'team', 'business')
      and p.plan_expires_at is not null
      and p.plan_expires_at < now()
      then 'free'
    when p.plan = 'premium' then 'pro'
    else coalesce(p.plan, 'free')
  end
  from public.profiles p
  where p.id = p_owner_id;
$$;

revoke all on function public.effective_owner_plan(uuid) from public;
grant execute on function public.effective_owner_plan(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ingredients / recipes / checklist_templates
-- ---------------------------------------------------------------------------

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
  v_max integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');

  if tg_table_name = 'ingredients' then
    -- Free only: 20. Paid plans unlimited.
    if v_plan <> 'free' then
      return new;
    end if;

    select count(*)::integer
    into v_count
    from public.ingredients i
    where i.venue_id = new.venue_id;

    if v_count >= 20 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_INGREDIENTS: maximum 20 ingredients per venue';
    end if;

  elsif tg_table_name = 'recipes' then
    if v_plan <> 'free' then
      return new;
    end if;

    select count(*)::integer
    into v_count
    from public.recipes r
    where r.venue_id = new.venue_id;

    if v_count >= 5 then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_RECIPES: maximum 5 recipes per venue';
    end if;

  elsif tg_table_name = 'checklist_templates' then
    -- Free: 1, Starter: 3, Pro+: unlimited
    if v_plan in ('pro', 'team', 'business') then
      return new;
    end if;

    v_max := case when v_plan = 'starter' then 3 else 1 end;

    select count(*)::integer
    into v_count
    from public.checklist_templates t
    where t.venue_id = new.venue_id;

    if v_count >= v_max then
      raise exception 'LIMIT_REACHED:FREE_LIMIT_TEMPLATES: maximum % checklist templates per venue', v_max;
    end if;
  end if;

  return new;
end;
$$;

-- Ensure triggers exist (idempotent)
drop trigger if exists ingredients_enforce_free_limit on public.ingredients;
create trigger ingredients_enforce_free_limit
  before insert on public.ingredients
  for each row
  execute function public.enforce_free_limit();

drop trigger if exists recipes_enforce_free_limit on public.recipes;
create trigger recipes_enforce_free_limit
  before insert on public.recipes
  for each row
  execute function public.enforce_free_limit();

drop trigger if exists checklist_templates_enforce_free_limit
  on public.checklist_templates;
create trigger checklist_templates_enforce_free_limit
  before insert on public.checklist_templates
  for each row
  execute function public.enforce_free_limit();

-- ---------------------------------------------------------------------------
-- stock_levels: Free 10, Starter 40, Pro+ unlimited
-- ---------------------------------------------------------------------------

create or replace function public.enforce_stock_item_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
  v_count integer;
  v_max integer;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  if v_owner_id is null then
    raise exception 'Venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');

  if v_plan in ('pro', 'team', 'business') then
    return new;
  end if;

  v_max := case when v_plan = 'starter' then 40 else 10 end;

  select count(*)::integer
  into v_count
  from public.stock_levels s
  where s.venue_id = new.venue_id;

  if v_count >= v_max then
    raise exception 'LIMIT_REACHED:FREE_LIMIT_STOCK_ITEMS: maximum % stock items per venue', v_max;
  end if;

  return new;
end;
$$;

drop trigger if exists stock_levels_enforce_free_limit on public.stock_levels;
create trigger stock_levels_enforce_free_limit
  before insert on public.stock_levels
  for each row
  execute function public.enforce_stock_item_limit();

-- ---------------------------------------------------------------------------
-- ingredient_price_history: Pro+ only
-- ---------------------------------------------------------------------------

create or replace function public.enforce_price_history_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
begin
  select v.owner_id
  into v_owner_id
  from public.ingredients i
  join public.venues v on v.id = i.venue_id
  where i.id = new.ingredient_id;

  if v_owner_id is null then
    raise exception 'Ingredient venue not found';
  end if;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');

  -- Pro / team / business (legacy premium normalized in effective_owner_plan)
  if v_plan in ('pro', 'team', 'business') then
    return new;
  end if;

  raise exception 'LIMIT_REACHED:FREE_LIMIT_PRICE_HISTORY: price history requires Pro';
end;
$$;

drop trigger if exists ingredient_price_history_enforce_plan
  on public.ingredient_price_history;

create trigger ingredient_price_history_enforce_plan
  before insert on public.ingredient_price_history
  for each row
  execute function public.enforce_price_history_plan();

-- Auto-log only for Pro+ (skip free/starter so inserts do not fail the ingredient write)
create or replace function public.log_ingredient_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_plan text;
begin
  select v.owner_id
  into v_owner_id
  from public.venues v
  where v.id = new.venue_id;

  v_plan := coalesce(public.effective_owner_plan(v_owner_id), 'free');

  if v_plan not in ('pro', 'team', 'business') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (new.id, new.price);
  elsif tg_op = 'UPDATE' and new.price is distinct from old.price then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (new.id, new.price);
  end if;

  return new;
end;
$$;
-- END MIGRATION: 20261201120000_enforce_plan_limits.sql

-- BEGIN MIGRATION: 20261202120000_public_share_revoke_whitelist.sql
-- =============================================================================
-- Public /r/[token] share hardening
-- -----------------------------------------------------------------------------
-- • Token remains gen_random_uuid() (128-bit opaque capability)
-- • Owner can revoke; revoked tokens make schedule_public return null → app 404
-- • schedule_preview stays a strict whitelist (no rates, venue ids, notes, prices)
-- • schedule_share(location, week, revoke) creates/rotates or revokes links
-- =============================================================================

alter table public.schedule_share_links
  add column if not exists revoked_at timestamptz;

comment on column public.schedule_share_links.token is
  'Opaque random UUID (≥128 bits). Never put sequential recipe/location ids in /r/ URLs.';

comment on column public.schedule_share_links.revoked_at is
  'When set, schedule_public ignores the row so the public link 404s.';

-- Whitelisted public preview only (defense in depth; same shape as before).
create or replace function public.schedule_preview(p_location uuid, p_week date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'venueName', l.name,
    'monday', p_week,
    'employees', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', e.id,
            'full_name', case
              when cardinality(parts.names) > 1
                then parts.names[1] || ' ' || left(parts.names[cardinality(parts.names)], 1) || '.'
              else parts.names[1]
            end
          )
          order by e.created_at, e.id
        ),
        '[]'::jsonb
      )
      from public.schedule_staff(l.id) e
      cross join lateral (
        select regexp_split_to_array(trim(e.full_name), '\s+') as names
      ) parts
    ),
    -- schedule_shifts already strips location_id from each assignment row
    'assignments', public.schedule_shifts(
      l.id,
      p_week,
      p_week + 7,
      array(select e.id from public.schedule_staff(l.id) e)
    )
  )
  from public.schedule_locations l
  where l.id = p_location;
$$;

revoke all on function public.schedule_preview(uuid, date)
  from public, anon, authenticated;

-- Anonymous /r/[token] entry: preview JSON only, active token only.
create or replace function public.schedule_public(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.preview
  from public.schedule_share_links s
  join public.schedule_locations l on l.id = s.location_id
  where s.token = p_token
    and s.revoked_at is null
    and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

revoke all on function public.schedule_public(uuid) from public;
grant execute on function public.schedule_public(uuid) to anon, authenticated;

-- Owner create / refresh / revoke. Keeps schedule_command share branch working
-- for older clients, and gives the app an explicit revoke path.
create or replace function public.schedule_share(
  p_location uuid,
  p_week date,
  p_revoke boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  scope record;
  selected_monday date := date_trunc('week', p_week)::date;
  shared_preview jsonb;
  result_token uuid;
begin
  select * into scope from public.schedule_scope(p_location, false);
  if not found
    or scope.location_id is distinct from p_location
    or scope.member_id is not null
    or scope.plan_rank < 1
    or p_week is null
    or not isfinite(p_week)
  then
    raise exception 'SCHEDULE_FORBIDDEN' using errcode = '42501';
  end if;

  perform 1 from public.schedule_locations l where l.id = scope.location_id for update;

  if p_revoke then
    update public.schedule_share_links s
      set revoked_at = now()
      where s.location_id = p_location
        and s.monday = selected_monday
        and s.revoked_at is null
    returning s.token into result_token;
    return case
      when result_token is null then '{}'::jsonb
      else jsonb_build_object('token', result_token)
    end;
  end if;

  shared_preview := public.schedule_preview(p_location, selected_monday);

  insert into public.schedule_share_links as s (location_id, monday, preview, token, revoked_at)
  values (p_location, selected_monday, shared_preview, gen_random_uuid(), null)
  on conflict on constraint schedule_share_links_location_id_monday_key do update set
    preview = excluded.preview,
    revoked_at = null,
    token = case
      when s.revoked_at is not null then gen_random_uuid()
      else s.token
    end,
    created_at = case
      when s.revoked_at is not null then now()
      else s.created_at
    end
  returning s.token into result_token;

  return jsonb_build_object('token', result_token, 'preview', shared_preview);
end;
$$;

revoke all on function public.schedule_share(uuid, date, boolean) from public, anon;
grant execute on function public.schedule_share(uuid, date, boolean) to authenticated;

-- Keep the legacy schedule_command 'share' path consistent: clear revoked_at and
-- rotate token after a revoke. Implemented by wrapping via schedule_share when
-- apps call the new RPC; older 'share' inserts still work until revoked_at is set.
-- Patch share branch by replacing only the share insert through a trigger-free
-- helper used from a tiny command shim is unnecessary if the app uses schedule_share.

-- Safe-column view stays locked (token + monday + preview, never location_id).
create or replace view public.public_schedule_shares
with (security_invoker = false)
as
select
  s.token,
  s.monday,
  s.preview
from public.schedule_share_links s
join public.schedule_locations l on l.id = s.location_id
where s.revoked_at is null
  and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;

revoke all on table public.public_schedule_shares from public, anon, authenticated;
-- END MIGRATION: 20261202120000_public_share_revoke_whitelist.sql

-- BEGIN MIGRATION: 20261203120000_delete_account.sql
-- Allow account deletion to check ingredient references after all cascades finish.
alter table public.recipe_items
  drop constraint recipe_items_ingredient_id_fkey,
  add constraint recipe_items_ingredient_id_fkey
    foreign key (ingredient_id) references public.ingredients (id)
    on delete no action deferrable initially immediate;

create function public.delete_account(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  signed_in_at timestamptz;
  expires_at timestamptz;
  checked_at timestamptz;
begin
  -- Serialize deletes started from different sessions of the same account.
  perform 1 from auth.users where id = p_user_id for update;
  if not found then
    return false;
  end if;

  select created_at, not_after into signed_in_at, expires_at
    from auth.sessions
    where id = p_session_id and user_id = p_user_id
    for update;

  checked_at := clock_timestamp();
  if signed_in_at is null
    or signed_in_at > checked_at
    or signed_in_at < checked_at - interval '5 minutes'
    or expires_at <= checked_at then
    return false;
  end if;

  -- Sessions, profiles, venues, and owned workspace data cascade from this row.
  set constraints public.recipe_items_ingredient_id_fkey deferred;
  delete from auth.users where id = p_user_id;
  set constraints public.recipe_items_ingredient_id_fkey immediate;
  return true;
end;
$$;

revoke all on function public.delete_account(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid, uuid) to service_role;
-- END MIGRATION: 20261203120000_delete_account.sql

-- BEGIN MIGRATION: 20261204120000_enable_rls_verification.sql
-- =============================================================================
-- Idempotent RLS verification for every public application table.
-- Older migrations already enable RLS; this pass re-asserts ENABLE + FORCE and
-- keeps owner/membership policies in place without rewriting history.
-- =============================================================================

-- Core kitchen domain
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.venues enable row level security;
alter table public.venues force row level security;

alter table public.ingredients enable row level security;
alter table public.ingredients force row level security;

alter table public.ingredient_price_history enable row level security;
alter table public.ingredient_price_history force row level security;

alter table public.recipes enable row level security;
alter table public.recipes force row level security;

alter table public.recipe_items enable row level security;
alter table public.recipe_items force row level security;

alter table public.checklist_templates enable row level security;
alter table public.checklist_templates force row level security;

alter table public.checklist_runs enable row level security;
alter table public.checklist_runs force row level security;

alter table public.stock_levels enable row level security;
alter table public.stock_levels force row level security;

alter table public.stock_moves enable row level security;
alter table public.stock_moves force row level security;

alter table public.stripe_webhook_events enable row level security;
alter table public.stripe_webhook_events force row level security;

-- Schedule domain
alter table public.schedule_locations enable row level security;
alter table public.schedule_locations force row level security;

alter table public.schedule_employees enable row level security;
alter table public.schedule_employees force row level security;

alter table public.schedule_assignments enable row level security;
alter table public.schedule_assignments force row level security;

alter table public.schedule_publications enable row level security;
alter table public.schedule_publications force row level security;

alter table public.schedule_requests enable row level security;
alter table public.schedule_requests force row level security;

alter table public.schedule_notifications enable row level security;
alter table public.schedule_notifications force row level security;

alter table public.schedule_share_links enable row level security;
alter table public.schedule_share_links force row level security;

alter table public.schedule_copy_undos enable row level security;
alter table public.schedule_copy_undos force row level security;
-- END MIGRATION: 20261204120000_enable_rls_verification.sql

-- BEGIN MIGRATION: 20261204120100_fk_and_composite_indexes.sql
-- =============================================================================
-- Missing foreign-key indexes + common filter composites.
-- Note: CREATE INDEX CONCURRENTLY cannot run inside a migration transaction.
-- =============================================================================

-- stock_moves.user_id FK lacked a supporting index
create index if not exists idx_stock_moves_user_id
  on public.stock_moves (user_id);

-- schedule_employees.location_id is filtered often outside the composite unique
create index if not exists idx_schedule_employees_location_id
  on public.schedule_employees (location_id);

-- schedule_requests employee path (week composite already exists)
create index if not exists idx_schedule_requests_employee_id
  on public.schedule_requests (employee_id);

-- schedule_notifications employee path (member composite already exists)
create index if not exists idx_schedule_notifications_employee_id
  on public.schedule_notifications (employee_id);

-- schedule_share_links location
create index if not exists idx_schedule_share_links_location_id
  on public.schedule_share_links (location_id);

-- schedule_copy_undos location
create index if not exists idx_schedule_copy_undos_location_id
  on public.schedule_copy_undos (location_id);

-- Composite list filters: venue/user + recency
create index if not exists idx_ingredients_venue_id_updated_at
  on public.ingredients (venue_id, updated_at desc);

create index if not exists idx_recipes_venue_id_updated_at
  on public.recipes (venue_id, updated_at desc);

create index if not exists idx_checklist_templates_venue_id_updated_at
  on public.checklist_templates (venue_id, updated_at desc);

create index if not exists idx_checklist_runs_user_id_updated_at
  on public.checklist_runs (user_id, updated_at desc);

create index if not exists idx_stock_levels_venue_id_updated_at
  on public.stock_levels (venue_id, updated_at desc);
-- END MIGRATION: 20261204120100_fk_and_composite_indexes.sql

-- BEGIN MIGRATION: 20261204120200_restock_ingredient.sql
-- =============================================================================
-- Atomic ingredient price restock: update ingredients + price_history together.
-- security invoker so RLS (venue ownership) still applies.
-- =============================================================================

create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.ingredients;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  -- At most two decimal places for money-like restock prices
  if round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Explicit history row (trigger also logs price changes; this keeps a
  -- restock-originated audit even if price is unchanged).
  insert into public.ingredient_price_history (ingredient_id, price)
  values (p_ingredient_id, p_new_price);

  return v_row;
end;
$$;

revoke all on function public.restock_ingredient(uuid, numeric, text) from public;
grant execute on function public.restock_ingredient(uuid, numeric, text)
  to authenticated;
-- END MIGRATION: 20261204120200_restock_ingredient.sql

-- BEGIN MIGRATION: 20261204120300_optimistic_locking_version.sql
-- =============================================================================
-- Optimistic locking: version column on ingredients and recipes.
-- Trigger bumps version on every UPDATE; clients filter with version = $n.
-- =============================================================================

alter table public.ingredients
  add column if not exists version integer not null default 1;

alter table public.recipes
  add column if not exists version integer not null default 1;

alter table public.ingredients
  drop constraint if exists ingredients_version_positive;
alter table public.ingredients
  add constraint ingredients_version_positive check (version >= 1);

alter table public.recipes
  drop constraint if exists recipes_version_positive;
alter table public.recipes
  add constraint recipes_version_positive check (version >= 1);

create or replace function public.bump_row_version()
returns trigger
language plpgsql
as $$
begin
  new.version := coalesce(old.version, 1) + 1;
  return new;
end;
$$;

drop trigger if exists ingredients_bump_version on public.ingredients;
create trigger ingredients_bump_version
  before update on public.ingredients
  for each row
  execute function public.bump_row_version();

drop trigger if exists recipes_bump_version on public.recipes;
create trigger recipes_bump_version
  before update on public.recipes
  for each row
  execute function public.bump_row_version();
-- END MIGRATION: 20261204120300_optimistic_locking_version.sql

-- BEGIN MIGRATION: 20261204120400_shift_checklist_items.sql
-- =============================================================================
-- Per-item checklist progress (last-write-wins per run_id + item_id).
-- Replaces whole-list overwrite for concurrent devices.
-- =============================================================================

create table if not exists public.shift_checklist_items (
  run_id uuid not null
    references public.checklist_runs (id) on delete cascade,
  item_id text not null,
  checked boolean not null default false,
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (run_id, item_id),
  constraint shift_checklist_items_item_id_len check (
    char_length(trim(item_id)) between 1 and 64
  )
);

create index if not exists idx_shift_checklist_items_run_id
  on public.shift_checklist_items (run_id);

create index if not exists idx_shift_checklist_items_checked_by
  on public.shift_checklist_items (checked_by)
  where checked_by is not null;

create index if not exists idx_shift_checklist_items_updated_at
  on public.shift_checklist_items (run_id, updated_at desc);

create or replace function public.shift_checklist_items_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if new.checked then
    new.checked_at := coalesce(new.checked_at, now());
    new.checked_by := coalesce(new.checked_by, auth.uid());
  else
    new.checked_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists shift_checklist_items_touch on public.shift_checklist_items;
create trigger shift_checklist_items_touch
  before insert or update on public.shift_checklist_items
  for each row
  execute function public.shift_checklist_items_set_updated_at();

alter table public.shift_checklist_items enable row level security;
alter table public.shift_checklist_items force row level security;

revoke all on table public.shift_checklist_items from public, anon, authenticated;
grant select, insert, update, delete on table public.shift_checklist_items
  to authenticated;

drop policy if exists "Owners manage own shift checklist items"
  on public.shift_checklist_items;

create policy "Owners manage own shift checklist items"
  on public.shift_checklist_items
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.checklist_runs r
      where r.id = run_id
        and r.user_id = auth.uid()
        and public.is_venue_owner(r.venue_id)
    )
  )
  with check (
    exists (
      select 1
      from public.checklist_runs r
      where r.id = run_id
        and r.user_id = auth.uid()
        and public.is_venue_owner(r.venue_id)
    )
  );

-- Upsert helper: last write per item wins without clobbering other items.
create or replace function public.upsert_shift_checklist_item(
  p_run_id uuid,
  p_item_id text,
  p_checked boolean
)
returns public.shift_checklist_items
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.shift_checklist_items;
begin
  insert into public.shift_checklist_items as sci (
    run_id,
    item_id,
    checked,
    checked_by,
    checked_at
  )
  values (
    p_run_id,
    p_item_id,
    coalesce(p_checked, false),
    case when coalesce(p_checked, false) then auth.uid() else null end,
    case when coalesce(p_checked, false) then now() else null end
  )
  on conflict (run_id, item_id) do update
    set
      checked = excluded.checked,
      checked_by = excluded.checked_by,
      checked_at = excluded.checked_at,
      updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.upsert_shift_checklist_item(uuid, text, boolean)
  from public;
grant execute on function public.upsert_shift_checklist_item(uuid, text, boolean)
  to authenticated;
-- END MIGRATION: 20261204120400_shift_checklist_items.sql

-- BEGIN MIGRATION: 20261204120500_missing_fk_and_composite_indexes.sql
-- =============================================================================
-- Missing foreign-key supporting indexes + remaining list composites.
--
-- Naming: idx_<table>_<column> (or idx_<table>_<col1>_<col2> for composites).
-- Note: CREATE INDEX CONCURRENTLY cannot run inside a migration transaction.
-- For very large production tables, prefer a maintenance window or a manual
-- CONCURRENTLY operation outside migrations, then record the index here as
-- CREATE INDEX IF NOT EXISTS for fresh environments.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- schedule_publications.published_by → profiles(id)
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_publications_published_by
  on public.schedule_publications (published_by);

-- ---------------------------------------------------------------------------
-- schedule_requests.decided_by → profiles(id)
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_requests_decided_by
  on public.schedule_requests (decided_by)
  where decided_by is not null;

-- ---------------------------------------------------------------------------
-- schedule_requests composite FK (location_id, employee_id)
-- Partial unique on pending rows is not enough for cascade/lookup on all rows.
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_requests_location_id_employee_id
  on public.schedule_requests (location_id, employee_id);

-- ---------------------------------------------------------------------------
-- schedule_requests composite FK (location_id, with_employee_id)
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_requests_location_id_with_employee_id
  on public.schedule_requests (location_id, with_employee_id)
  where with_employee_id is not null;

-- ---------------------------------------------------------------------------
-- schedule_assignments composite FK (location_id, employee_id)
-- PK is (location_id, date, employee_id) — date sits between the FK columns.
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_assignments_location_id_employee_id
  on public.schedule_assignments (location_id, employee_id);

-- ---------------------------------------------------------------------------
-- schedule_employees.user_id → auth.users(id)
-- Existing partial index is WHERE active only; FK cascades need all rows.
-- ---------------------------------------------------------------------------
create index if not exists idx_schedule_employees_user_id
  on public.schedule_employees (user_id)
  where user_id is not null;

-- ---------------------------------------------------------------------------
-- Composite list filters (owner/venue scope + recency)
-- ---------------------------------------------------------------------------
create index if not exists idx_checklist_runs_venue_id_updated_at
  on public.checklist_runs (venue_id, updated_at desc);

create index if not exists idx_venues_owner_id_updated_at
  on public.venues (owner_id, updated_at desc);

create index if not exists idx_stock_moves_venue_id_ingredient_id_created_at
  on public.stock_moves (venue_id, ingredient_id, created_at desc);

create index if not exists idx_schedule_publications_location_id_published_at
  on public.schedule_publications (location_id, published_at desc);
-- END MIGRATION: 20261204120500_missing_fk_and_composite_indexes.sql

-- BEGIN MIGRATION: 20261204120600_restock_price_history_once.sql
-- Starter can restock with a price (one history row per restock).
-- History remains readable only on Pro+.
-- Replaces the always-insert path from 20261204120200 (which double-logged
-- when the price-change trigger also fired).

alter policy "Owners can select ingredient price history"
on public.ingredient_price_history
using (
  (select public.effective_owner_plan(auth.uid())) in ('pro', 'team', 'business')
  and exists (
    select 1 from public.ingredients i
    where i.id = ingredient_id and public.is_venue_owner(i.venue_id)
  )
);

alter policy "Owners can insert ingredient price history"
on public.ingredient_price_history
with check (
  (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'team', 'business')
  and exists (
    select 1 from public.ingredients i
    where i.id = ingredient_id and public.is_venue_owner(i.venue_id)
  )
);

-- Starter+ may insert history via restock; free stays blocked by RLS above.
drop trigger if exists ingredient_price_history_enforce_plan
  on public.ingredient_price_history;

-- Auto-log price on ingredient insert/change for Starter+ (Pro+ can still read).
create or replace function public.log_ingredient_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.venues v
    where v.id = new.venue_id
      and public.effective_owner_plan(v.owner_id) in ('starter', 'pro', 'team', 'business')
  ) and (tg_op = 'INSERT' or new.price is distinct from old.price) then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (new.id, new.price);
  end if;
  return new;
end;
$$;

create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old_price numeric;
  v_venue_id uuid;
  v_owner_id uuid;
  v_row public.ingredients;
  v_note text;
begin
  v_note := nullif(trim(coalesce(p_note, '')), '');

  if p_ingredient_id is null
     or p_new_price is null
     or p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price <= 0
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price
     or (v_note is not null and char_length(v_note) > 500) then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select i.price, i.venue_id, v.owner_id
  into v_old_price, v_venue_id, v_owner_id
  from public.ingredients i
  join public.venues v on v.id = i.venue_id
  where i.id = p_ingredient_id
  for update of i;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Plan follows venue owner (same rule as limit triggers), not a bare client claim.
  if coalesce(public.effective_owner_plan(v_owner_id), 'free')
       not in ('starter', 'pro', 'team', 'business') then
    raise exception 'LIMIT_REACHED: price restock requires Starter' using errcode = '42501';
  end if;

  if not public.is_venue_owner(v_venue_id) then
    raise exception 'NOT_VENUE_OWNER' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case when v_note is null then notes else left(v_note, 500) end
  where id = p_ingredient_id
  returning * into strict v_row;

  -- Trigger already logs when price changes. Same-price restock still needs one row.
  if v_old_price is not distinct from v_row.price then
    insert into public.ingredient_price_history (ingredient_id, price)
    values (v_row.id, v_row.price);
  end if;

  return v_row;
end;
$$;

revoke all on function public.restock_ingredient(uuid, numeric, text) from public;
grant execute on function public.restock_ingredient(uuid, numeric, text)
  to authenticated;
-- END MIGRATION: 20261204120600_restock_price_history_once.sql

-- BEGIN MIGRATION: 20261204120700_backfill_shift_checklist_items.sql
-- A materialized item (including an unchecked one) takes precedence.
alter table public.shift_checklist_items disable trigger shift_checklist_items_touch;
insert into public.shift_checklist_items (run_id, item_id, checked, checked_by, checked_at, updated_at)
select r.id, ids.item_id, true, r.user_id, r.updated_at, r.updated_at
from public.checklist_runs r
cross join lateral jsonb_array_elements(r.checked_item_ids) as j(value)
cross join lateral (select j.value #>> '{}' as item_id) as ids
where jsonb_typeof(j.value) = 'string'
  and length(ids.item_id) <= 64
  and length(trim(ids.item_id)) > 0
on conflict (run_id, item_id) do nothing;
alter table public.shift_checklist_items enable trigger shift_checklist_items_touch;

create or replace function public.shift_checklist_items_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := clock_timestamp();
  new.checked_at := case when new.checked then new.updated_at end;
  new.checked_by := case when new.checked then coalesce(auth.uid(), new.checked_by) end;
  return new;
end;
$$;

-- Replay old clients' snapshots as differences against their legacy baseline.
create function public.apply_legacy_checklist_snapshot()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  baseline jsonb := '[]'::jsonb;
  baseline_at timestamptz := new.updated_at;
begin
  if tg_op = 'UPDATE' then
    baseline := old.checked_item_ids;
    baseline_at := old.updated_at;
  end if;
  if baseline = new.checked_item_ids then
    return null;
  end if;

  insert into public.shift_checklist_items (run_id, item_id, checked, checked_by, checked_at)
  select new.id, id, checked, case when checked then new.user_id end,
         case when checked then now() end
  from (
    select distinct value #>> '{}' as id, true as checked
    from jsonb_array_elements(new.checked_item_ids)
    where jsonb_typeof(value) = 'string' and not baseline @> jsonb_build_array(value)
    union all
    select distinct value #>> '{}', false
    from jsonb_array_elements(baseline)
    where jsonb_typeof(value) = 'string' and not new.checked_item_ids @> jsonb_build_array(value)
  ) as delta
  where length(id) <= 64 and length(trim(id)) > 0
  on conflict (run_id, item_id) do update
  set checked = excluded.checked, checked_by = excluded.checked_by, checked_at = excluded.checked_at
  where shift_checklist_items.checked = not excluded.checked
    and shift_checklist_items.updated_at <= baseline_at;
  return null;
end;
$$;

create trigger checklist_runs_sync_legacy_items
after insert or update of checked_item_ids on public.checklist_runs
for each row execute function public.apply_legacy_checklist_snapshot();
-- END MIGRATION: 20261204120700_backfill_shift_checklist_items.sql

-- BEGIN MIGRATION: 20261204120800_owner_created_at_index.sql
-- The primary venue query orders the venues visible to the owner by creation time.
create index if not exists idx_venues_owner_id_created_at
  on public.venues (owner_id, created_at);
-- END MIGRATION: 20261204120800_owner_created_at_index.sql

-- BEGIN MIGRATION: 20261204120900_checklist_template_scope.sql
alter policy "Owners can insert own checklist runs"
on public.checklist_runs
with check (
  auth.uid() = user_id
  and public.is_venue_owner(venue_id)
  and exists (
    select 1 from public.checklist_templates t
    where t.id = template_id and t.venue_id = checklist_runs.venue_id
  )
);

alter policy "Owners can update own checklist runs"
on public.checklist_runs
with check (
  auth.uid() = user_id
  and public.is_venue_owner(venue_id)
  and exists (
    select 1 from public.checklist_templates t
    where t.id = template_id and t.venue_id = checklist_runs.venue_id
  )
);
-- END MIGRATION: 20261204120900_checklist_template_scope.sql

-- BEGIN MIGRATION: 20261204121000_record_legal_consents_with_user_session.sql
-- Registration stores consent in Auth metadata until a verified user session
-- can insert it through the existing owner-only legal_consents RLS policies.
drop trigger if exists on_auth_user_legal_consents on auth.users;
drop function if exists public.record_signup_legal_consents();
-- END MIGRATION: 20261204121000_record_legal_consents_with_user_session.sql

-- BEGIN MIGRATION: 20261204121100_billing_subscriptions.sql
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stripe_customer_id text not null,
  stripe_subscription_id text not null unique,
  stripe_price_id text,
  plan_key text not null check (plan_key in ('free', 'starter', 'pro')),
  status text not null check (status in ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions(user_id);
create trigger subscriptions_set_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from public, anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
create policy subscriptions_select_own on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke update on public.profiles from public, anon, authenticated;
revoke update (plan, plan_expires_at, stripe_customer_id) on public.profiles from public, anon, authenticated;
grant update (full_name) on public.profiles to authenticated;
-- END MIGRATION: 20261204121100_billing_subscriptions.sql

-- BEGIN MIGRATION: 20261204121200_billing_entitlements.sql
-- Internal selection shared by the RPC, legacy profile projection and database guards.
create function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select resolved.plan, s, resolved.in_grace and s.plan_key <> 'free'
  from public.subscriptions s
  cross join lateral (
    select coalesce(s.status = 'past_due' and now() >= s.current_period_end
      and now() < s.current_period_end + interval '168 hours', false) as in_grace
  ) timing
  cross join lateral (
    select case when s.status in ('active', 'trialing') or timing.in_grace
      then s.plan_key else 'free' end as plan, timing.in_grace
  ) resolved
  where s.user_id = p_user_id
  order by case resolved.plan when 'pro' then 2 when 'starter' then 1 else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;
revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

create function public.get_entitlements(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  entitlement record;
  effective text;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free', 'schedule', effective <> 'free',
      'priceHistory', effective = 'pro', 'foodCostVariance', effective = 'pro',
      'basicReports', effective = 'pro', 'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free', 'stockRestock', effective <> 'free',
      'stockInventory', effective = 'pro'
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when effective <> 'pro' then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1
    )
  );
end
$$;
revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

create or replace function public.effective_owner_plan(p_owner_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when auth.uid() = p_owner_id or current_setting('role') in ('none', 'service_role')
    then coalesce((select plan from public.billing_entitlement_row(p_owner_id)), 'free')
    else 'free' end
$$;

-- Existing schedule RPCs can inspect the workspace owner's actual plan.
create or replace function public.schedule_rank(p_owner uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case (select plan from public.billing_entitlement_row(p_owner))
    when 'pro' then 2 when 'starter' then 1 else 0 end
$$;
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;

-- Fold plan checks into storage permissions for existing direct stock clients.
create policy stock_moves_check_billing on public.stock_moves as restrictive
  for insert to authenticated with check (
    (type <> 'otpis' or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro'))
    and (type <> 'korekcija' or (select public.effective_owner_plan(auth.uid())) = 'pro')
    and (type <> 'dopuna' or unit_cost is null
      or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro'))
  );
-- END MIGRATION: 20261204121200_billing_entitlements.sql

-- BEGIN MIGRATION: 20261204121300_billing_stripe_events.sql
-- A single lease covers each external Stripe read or customer lifecycle operation.
create table public.billing_locks (
  key text primary key,
  token uuid not null,
  expires_at timestamptz not null,
  authorized_session_id uuid
);
alter table public.billing_locks enable row level security;
revoke all on public.billing_locks from public, anon, authenticated;

create function public.claim_billing_lock(p_key text, p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.billing_locks as held(key, token, expires_at)
    values (p_key, p_token, clock_timestamp() + interval '5 minutes')
  on conflict (key) do update
    set token = excluded.token, expires_at = excluded.expires_at, authorized_session_id = null
    where held.expires_at <= clock_timestamp();
  return found;
end
$$;

create function public.release_billing_lock(p_key text, p_token uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.billing_locks where key = p_key and token = p_token
$$;

revoke all on function public.claim_billing_lock(text, uuid) from public, anon, authenticated;
revoke all on function public.release_billing_lock(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_billing_lock(text, uuid) to service_role;
grant execute on function public.release_billing_lock(text, uuid) to service_role;

create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  payload jsonb,
  attempts integer not null default 0
);
alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from public, anon, authenticated;
grant select, insert, update, delete on public.stripe_events to service_role;

-- Event attempts are durable even when Stripe or the following transaction fails.
create function public.begin_stripe_event(p_id text, p_type text, p_payload jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  attempt integer;
begin
  insert into public.stripe_events(id, type, payload) values (p_id, p_type, p_payload)
    on conflict (id) do nothing;
  update public.stripe_events set attempts = attempts + 1
    where id = p_id and processed_at is null returning attempts into attempt;
  if not found then return null; end if;
  return attempt;
end
$$;

create function public.finish_stripe_event(
  p_id text, p_lock_key text, p_token uuid, p_user_id uuid, p_customer_id text, p_subscription jsonb
) returns text language plpgsql security definer set search_path = public as $$
declare
  event_processed_at timestamptz;
  snapshot public.subscriptions;
  entitlement record;
  outcome text := 'ignored';
begin
  select processed_at into strict event_processed_at
    from public.stripe_events where id = p_id for update;
  if event_processed_at is not null then return 'duplicate'; end if;

  if p_lock_key is not null then
    perform from public.billing_locks where key = p_lock_key and token = p_token
      and expires_at > clock_timestamp() for update;
    if not found then raise exception 'Billing lock expired'; end if;
  elsif p_subscription is not null then
    raise exception 'Billing lock required';
  end if;

  if p_user_id is not null then
    perform from auth.users where id = p_user_id for update;
    if found then
      update public.profiles set stripe_customer_id = p_customer_id
        where id = p_user_id and p_customer_id is not null
        and (stripe_customer_id is null or stripe_customer_id = p_customer_id);
      if not found then
        update public.stripe_events set processed_at = now() where id = p_id;
        return 'ignored';
      end if;

      if p_subscription is not null then
        snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);
        insert into public.subscriptions as existing (
          user_id, stripe_customer_id, stripe_subscription_id, stripe_price_id, plan_key, status,
          current_period_start, current_period_end, trial_end, cancel_at_period_end
        ) values (
          p_user_id, p_customer_id, snapshot.stripe_subscription_id, snapshot.stripe_price_id,
          snapshot.plan_key, snapshot.status, snapshot.current_period_start, snapshot.current_period_end,
          snapshot.trial_end, snapshot.cancel_at_period_end
        )
        on conflict (stripe_subscription_id) do update set
          stripe_price_id = excluded.stripe_price_id, plan_key = excluded.plan_key,
          status = excluded.status, current_period_start = excluded.current_period_start,
          current_period_end = excluded.current_period_end, trial_end = excluded.trial_end,
          cancel_at_period_end = excluded.cancel_at_period_end
        where existing.user_id = excluded.user_id
          and existing.stripe_customer_id = excluded.stripe_customer_id;

        if found then
          select * into entitlement from public.billing_entitlement_row(p_user_id);
          update public.profiles set
            plan = coalesce(entitlement.plan, 'free'),
            plan_expires_at = case when entitlement.grace
              then (entitlement.subscription).current_period_end + interval '168 hours'
              when entitlement.plan <> 'free' then (entitlement.subscription).current_period_end end
          where id = p_user_id;
          outcome := 'processed';
        end if;
      else
        outcome := 'processed';
      end if;
    end if;
  end if;
  update public.stripe_events set processed_at = now() where id = p_id;
  return outcome;
end
$$;

revoke all on function public.begin_stripe_event(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.finish_stripe_event(text, text, uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.begin_stripe_event(text, text, jsonb) to service_role;
grant execute on function public.finish_stripe_event(text, text, uuid, uuid, text, jsonb) to service_role;
-- END MIGRATION: 20261204121300_billing_stripe_events.sql

-- BEGIN MIGRATION: 20261204121400_billing_delete_preflight.sql
-- Authorize the external Stripe side effect while holding the account billing lock.
create function public.authorize_billing_account_deletion(
  p_user_id uuid, p_session_id uuid, p_token uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.billing_locks set authorized_session_id = p_session_id
    where key = 'customer:' || p_user_id::text and token = p_token and expires_at > clock_timestamp()
    and exists (
      select 1 from auth.sessions
      where id = p_session_id and user_id = p_user_id
        and created_at between clock_timestamp() - interval '5 minutes' and clock_timestamp()
        and (not_after is null or not_after > clock_timestamp())
    );
  return found;
end
$$;

-- A successfully authorized deletion can complete after the original five-minute
-- sign-in window, while the verified session and the exclusive operation remain valid.
create function public.delete_billing_account(
  p_user_id uuid, p_session_id uuid, p_token uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform from public.billing_locks
    where key = 'customer:' || p_user_id::text and token = p_token
      and authorized_session_id = p_session_id and expires_at > clock_timestamp() for update;
  if not found then return false; end if;

  perform from auth.users where id = p_user_id for update;
  if not found then return false; end if;
  perform from auth.sessions where id = p_session_id and user_id = p_user_id
    and (not_after is null or not_after > clock_timestamp()) for update;
  if not found then return false; end if;

  set constraints public.recipe_items_ingredient_id_fkey deferred;
  delete from auth.users where id = p_user_id;
  set constraints public.recipe_items_ingredient_id_fkey immediate;
  return true;
end
$$;

revoke all on function public.authorize_billing_account_deletion(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.delete_billing_account(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.authorize_billing_account_deletion(uuid, uuid, uuid) to service_role;
grant execute on function public.delete_billing_account(uuid, uuid, uuid) to service_role;
-- END MIGRATION: 20261204121400_billing_delete_preflight.sql

-- BEGIN MIGRATION: 20261204121500_billing_stock_adjustments.sql
-- Keep the quantity change and its paid stock movement in one transaction.
create function public.record_stock_adjustment(
  p_venue_id uuid, p_type text, p_lines jsonb
) returns void language plpgsql security invoker set search_path = public as $$
declare
  feature text;
  line record;
  previous_qty numeric;
  delta numeric;
begin
  if p_type is null or p_type not in ('otpis', 'korekcija')
    or jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Invalid adjustment' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) = 0 or (p_type = 'otpis' and jsonb_array_length(p_lines) <> 1) then
    raise exception 'Invalid adjustment lines' using errcode = '22023';
  end if;
  feature := case p_type when 'otpis' then 'stockWriteOff' else 'stockInventory' end;
  if not coalesce((public.get_entitlements(auth.uid())->'features'->>feature)::boolean, false) then
    raise exception 'UPGRADE_REQUIRED' using errcode = '42501';
  end if;
  if not public.is_venue_owner(p_venue_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  for line in
    select * from jsonb_to_recordset(p_lines) as entry(
      ingredient_id uuid, qty numeric, unit_cost numeric, reason text, note text
    ) order by ingredient_id
  loop
    if line.qty is null or line.qty in ('NaN', 'Infinity', '-Infinity')
      or line.qty < 0 or (p_type = 'otpis' and line.qty = 0)
      or (line.unit_cost is not null and (line.unit_cost < 0 or line.unit_cost in ('NaN', 'Infinity'))) then
      raise exception 'Invalid adjustment amount' using errcode = '22023';
    end if;
    if not exists (select from public.ingredients where id = line.ingredient_id and venue_id = p_venue_id) then
      raise exception 'Ingredient not found' using errcode = '22023';
    end if;

    select qty into previous_qty from public.stock_levels
      where venue_id = p_venue_id and ingredient_id = line.ingredient_id for update;
    if not found then
      insert into public.stock_levels(venue_id, ingredient_id)
        values (p_venue_id, line.ingredient_id) on conflict (venue_id, ingredient_id) do nothing;
      select qty into strict previous_qty from public.stock_levels
        where venue_id = p_venue_id and ingredient_id = line.ingredient_id for update;
    end if;
    delta := round(case p_type when 'otpis' then -line.qty else line.qty - previous_qty end, 4);
    if delta <> 0 then
      update public.stock_levels set qty = previous_qty + delta
        where venue_id = p_venue_id and ingredient_id = line.ingredient_id;
      insert into public.stock_moves(venue_id, ingredient_id, type, qty_delta, unit_cost, reason, note, user_id)
        values (p_venue_id, line.ingredient_id, p_type, delta, line.unit_cost,
          case p_type when 'otpis' then line.reason else 'inventura' end,
          nullif(trim(line.note), ''), auth.uid());
    end if;
  end loop;
end
$$;
revoke all on function public.record_stock_adjustment(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_stock_adjustment(uuid, text, jsonb) to authenticated;

-- Existing clients update only the undo marker. Keep move type and amount immutable.
revoke update on public.stock_moves from public, anon, authenticated;
grant update (undone) on public.stock_moves to authenticated;
-- END MIGRATION: 20261204121500_billing_stock_adjustments.sql

-- BEGIN MIGRATION: 20261204121600_paddle_billing.sql
-- Keep historical billing rows intact while Paddle starts with its own identities.
alter table public.profiles add column paddle_customer_id text unique;
alter table public.subscriptions
  alter column stripe_customer_id drop not null,
  alter column stripe_subscription_id drop not null,
  add column paddle_customer_id text,
  add column paddle_subscription_id text unique,
  add column paddle_price_id text,
  add column paddle_event_at timestamptz,
  add column paid_access_plan text check (paid_access_plan in ('starter', 'pro')),
  add column paid_access_until timestamptz,
  add constraint subscriptions_provider_identity check (
    (stripe_subscription_id is not null and stripe_customer_id is not null and
      paddle_subscription_id is null and paddle_customer_id is null)
    or
    (paddle_subscription_id is not null and paddle_customer_id is not null and
      stripe_subscription_id is null and stripe_customer_id is null)
  );

create table public.paddle_checkout_authorizations (
  transaction_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_id text not null,
  price_id text not null,
  subscription_id text unique
);
alter table public.paddle_checkout_authorizations enable row level security;
revoke all on public.paddle_checkout_authorizations from public, anon, authenticated;
grant select, insert on public.paddle_checkout_authorizations to service_role;

create table public.paddle_released_customers (
  customer_id text primary key,
  former_user_id uuid not null
);
alter table public.paddle_released_customers enable row level security;
revoke all on public.paddle_released_customers from public, anon, authenticated;
grant select on public.paddle_released_customers to service_role;

create table public.paddle_events (
  id text primary key,
  processed_at timestamptz not null default now()
);
alter table public.paddle_events enable row level security;
revoke all on public.paddle_events from public, anon, authenticated;

create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select case
    when s.status in ('active', 'trialing') and s.paid_access_until > now()
      then coalesce(s.paid_access_plan, s.plan_key)
    when s.status in ('active', 'trialing') or timing.in_grace then s.plan_key
    else 'free'
  end as plan, s, timing.in_grace and s.plan_key <> 'free'
  from public.subscriptions s
  cross join lateral (
    select coalesce(s.status = 'past_due' and now() >= s.current_period_end
      and now() < s.current_period_end + interval '168 hours', false) as in_grace
  ) timing
  where s.user_id = p_user_id and s.paddle_subscription_id is not null
  order by
    case when s.status in ('active', 'trialing') and s.paid_access_until > now()
      then case s.paid_access_plan when 'pro' then 2 when 'starter' then 1 else 0 end
      when s.status in ('active', 'trialing') or timing.in_grace
      then case s.plan_key when 'pro' then 2 when 'starter' then 1 else 0 end
      else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;

create function public.apply_paddle_subscription(
  p_event_id text, p_occurred_at timestamptz, p_transaction_id text, p_subscription jsonb
) returns text language plpgsql security definer set search_path = public as $$
declare
  snapshot public.subscriptions;
  owner_id uuid;
  entitlement record;
begin
  if exists (select from public.paddle_events where id = p_event_id) then return 'duplicate'; end if;

  snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);
  select id into owner_id from public.profiles
    where paddle_customer_id = snapshot.paddle_customer_id;
  if not found then return 'unknown_customer'; end if;
  perform from auth.users where id = owner_id for key share;
  if not found then return 'unknown_customer'; end if;
  perform from public.profiles where id = owner_id
    and paddle_customer_id = snapshot.paddle_customer_id for update;
  if not found then return 'unknown_customer'; end if;

  if not exists (
    select from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
      and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id
  ) then
    if p_transaction_id is null then return 'awaiting_checkout'; end if;
    update public.paddle_checkout_authorizations set subscription_id = snapshot.paddle_subscription_id
      where transaction_id = p_transaction_id and customer_id = snapshot.paddle_customer_id
        and user_id = owner_id and price_id = snapshot.paddle_price_id
        and (subscription_id is null or subscription_id = snapshot.paddle_subscription_id);
    if not found then return 'unauthorized_checkout'; end if;
  end if;

  insert into public.paddle_events(id) values (p_event_id) on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  insert into public.subscriptions as existing (
    user_id, paddle_customer_id, paddle_subscription_id, paddle_price_id, paddle_event_at,
    plan_key, status, current_period_start, current_period_end, trial_end,
    cancel_at_period_end, paid_access_plan, paid_access_until
  ) values (
    owner_id, snapshot.paddle_customer_id, snapshot.paddle_subscription_id, snapshot.paddle_price_id,
    p_occurred_at, snapshot.plan_key, snapshot.status, snapshot.current_period_start,
    snapshot.current_period_end, snapshot.trial_end, snapshot.cancel_at_period_end,
    snapshot.paid_access_plan, snapshot.paid_access_until
  )
  on conflict (paddle_subscription_id) do update set
    paddle_event_at = excluded.paddle_event_at,
    paddle_price_id = excluded.paddle_price_id,
    plan_key = excluded.plan_key,
    status = excluded.status,
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    trial_end = excluded.trial_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    paid_access_plan = excluded.paid_access_plan,
    paid_access_until = excluded.paid_access_until
  where existing.paddle_event_at < excluded.paddle_event_at
    and existing.user_id = excluded.user_id
    and existing.paddle_customer_id = excluded.paddle_customer_id;

  if found then
    select * into entitlement from public.billing_entitlement_row(owner_id);
    update public.profiles set plan = coalesce(entitlement.plan, 'free'),
      plan_expires_at = case when entitlement.grace
        then (entitlement.subscription).current_period_end + interval '168 hours'
        when entitlement.plan <> 'free' then (entitlement.subscription).current_period_end end
    where id = owner_id;
  end if;
  return 'processed';
end
$$;

revoke all on function public.apply_paddle_subscription(text, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_paddle_subscription(text, timestamptz, text, jsonb) to service_role;

-- Release the account binding only within the same transaction that removes the verified user.
create or replace function public.delete_billing_account(
  p_user_id uuid, p_session_id uuid, p_token uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform from public.billing_locks
    where key = 'customer:' || p_user_id::text and token = p_token
      and authorized_session_id = p_session_id and expires_at > clock_timestamp() for update;
  if not found then return false; end if;

  perform from auth.users where id = p_user_id for update;
  if not found then return false; end if;
  perform from auth.sessions where id = p_session_id and user_id = p_user_id
    and (not_after is null or not_after > clock_timestamp()) for update;
  if not found then return false; end if;

  insert into public.paddle_released_customers(customer_id, former_user_id)
    select paddle_customer_id, id from public.profiles
    where id = p_user_id and paddle_customer_id is not null
    on conflict (customer_id) do update set former_user_id = excluded.former_user_id;

  set constraints public.recipe_items_ingredient_id_fkey deferred;
  delete from auth.users where id = p_user_id;
  set constraints public.recipe_items_ingredient_id_fkey immediate;
  return true;
end
$$;
-- END MIGRATION: 20261204121600_paddle_billing.sql

-- BEGIN MIGRATION: 20261204121700_harden_handle_new_user.sql
-- =============================================================================
-- Harden signup trigger: profile + default venue must always succeed under
-- FORCE ROW LEVEL SECURITY. Runs as definer (postgres) with a fixed search_path.
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, coalesce(v_full_name, ''))
  on conflict (id) do update
    set full_name = excluded.full_name,
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name;

  insert into public.venues (owner_id, name)
  select new.id, coalesce(v_venue_name, 'Moj lokal')
  where not exists (
    select 1
    from public.venues v
    where v.owner_id = new.id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to postgres, service_role;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
-- END MIGRATION: 20261204121700_harden_handle_new_user.sql

-- BEGIN MIGRATION: 20261205120000_workspaces_schema.sql
-- =============================================================================
-- P8 F1 step 1: workspaces, members, invites (RLS on; policies in later migration)
-- =============================================================================

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint workspaces_name_length check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null
    constraint workspace_members_role_check check (role in ('owner', 'manager', 'chef', 'cook')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_id_idx
  on public.workspace_members (user_id);

create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role text not null
    constraint workspace_invites_role_check check (role in ('manager', 'chef', 'cook')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint workspace_invites_email_normalized check (email = lower(trim(email)))
);

create index if not exists workspace_invites_workspace_id_idx
  on public.workspace_invites (workspace_id);

create index if not exists workspace_invites_email_idx
  on public.workspace_invites (email);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;

alter table public.workspaces force row level security;
alter table public.workspace_members force row level security;
alter table public.workspace_invites force row level security;

revoke all on table public.workspaces from public, anon, authenticated;
revoke all on table public.workspace_members from public, anon, authenticated;
revoke all on table public.workspace_invites from public, anon, authenticated;

grant select, insert, update, delete on table public.workspaces to authenticated;
grant select, insert, update, delete on table public.workspace_members to authenticated;
grant select, insert, update, delete on table public.workspace_invites to authenticated;
-- END MIGRATION: 20261205120000_workspaces_schema.sql

-- BEGIN MIGRATION: 20261205120100_workspaces_backfill.sql
-- =============================================================================
-- P8 F1 step 2: one workspace per existing user + workspace_id on domain tables
-- =============================================================================

-- 1) One owner workspace per auth user (including users with no domain data).
with users_needing as (
  select u.id as user_id,
         row_number() over (order by u.created_at nulls last, u.id) as rn
  from auth.users u
  where not exists (
    select 1
    from public.workspace_members wm
    where wm.user_id = u.id
      and wm.role = 'owner'
  )
),
created as (
  insert into public.workspaces (name)
  select 'Moja kuhinja'
  from users_needing
  returning id, created_at
),
created_numbered as (
  select id as workspace_id,
         row_number() over (order by created_at, id) as rn
  from created
)
insert into public.workspace_members (workspace_id, user_id, role)
select c.workspace_id, u.user_id, 'owner'
from users_needing u
join created_numbered c on c.rn = u.rn
on conflict do nothing;

-- Each user's primary owner workspace is computed inline in the UPDATEs below
-- (was a temp table ON COMMIT DROP, which breaks when statements run one by one).

-- ---------------------------------------------------------------------------
-- venues
-- ---------------------------------------------------------------------------
alter table public.venues
  add column if not exists workspace_id uuid;

update public.venues v
set workspace_id = t.workspace_id
from (
  -- Each user's primary owner workspace (earliest membership). Inline instead of
  -- a temp table so the statement works when run on its own (SQL editor).
  select distinct on (wm.user_id) wm.user_id, wm.workspace_id
  from public.workspace_members wm
  where wm.role = 'owner'
  order by wm.user_id, wm.created_at asc, wm.workspace_id
) t
where v.owner_id = t.user_id
  and v.workspace_id is null;

do $$
begin
  if exists (select 1 from public.venues where workspace_id is null) then
    raise exception 'venues backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.venues
  alter column workspace_id set not null;

alter table public.venues
  drop constraint if exists venues_workspace_id_fkey;
alter table public.venues
  add constraint venues_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

create index if not exists venues_workspace_id_idx on public.venues (workspace_id);
create index if not exists venues_workspace_id_created_at_idx
  on public.venues (workspace_id, created_at);

-- ---------------------------------------------------------------------------
-- ingredients
-- ---------------------------------------------------------------------------
alter table public.ingredients
  add column if not exists workspace_id uuid;

update public.ingredients i
set workspace_id = v.workspace_id
from public.venues v
where i.venue_id = v.id
  and i.workspace_id is null;

do $$
begin
  if exists (select 1 from public.ingredients where workspace_id is null) then
    raise exception 'ingredients backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.ingredients alter column workspace_id set not null;
alter table public.ingredients drop constraint if exists ingredients_workspace_id_fkey;
alter table public.ingredients
  add constraint ingredients_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists ingredients_workspace_id_idx on public.ingredients (workspace_id);
create index if not exists ingredients_workspace_id_name_idx
  on public.ingredients (workspace_id, name);

-- ---------------------------------------------------------------------------
-- recipes
-- ---------------------------------------------------------------------------
alter table public.recipes
  add column if not exists workspace_id uuid;

update public.recipes r
set workspace_id = v.workspace_id
from public.venues v
where r.venue_id = v.id
  and r.workspace_id is null;

do $$
begin
  if exists (select 1 from public.recipes where workspace_id is null) then
    raise exception 'recipes backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.recipes alter column workspace_id set not null;
alter table public.recipes drop constraint if exists recipes_workspace_id_fkey;
alter table public.recipes
  add constraint recipes_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists recipes_workspace_id_idx on public.recipes (workspace_id);
create index if not exists recipes_workspace_id_name_idx
  on public.recipes (workspace_id, name);

-- ---------------------------------------------------------------------------
-- recipe_items
-- ---------------------------------------------------------------------------
alter table public.recipe_items
  add column if not exists workspace_id uuid;

update public.recipe_items ri
set workspace_id = r.workspace_id
from public.recipes r
where ri.recipe_id = r.id
  and ri.workspace_id is null;

do $$
begin
  if exists (select 1 from public.recipe_items where workspace_id is null) then
    raise exception 'recipe_items backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.recipe_items alter column workspace_id set not null;
alter table public.recipe_items drop constraint if exists recipe_items_workspace_id_fkey;
alter table public.recipe_items
  add constraint recipe_items_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists recipe_items_workspace_id_idx on public.recipe_items (workspace_id);

-- ---------------------------------------------------------------------------
-- ingredient_price_history
-- ---------------------------------------------------------------------------
alter table public.ingredient_price_history
  add column if not exists workspace_id uuid;

update public.ingredient_price_history h
set workspace_id = i.workspace_id
from public.ingredients i
where h.ingredient_id = i.id
  and h.workspace_id is null;

do $$
begin
  if exists (select 1 from public.ingredient_price_history where workspace_id is null) then
    raise exception 'ingredient_price_history backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.ingredient_price_history alter column workspace_id set not null;
alter table public.ingredient_price_history drop constraint if exists ingredient_price_history_workspace_id_fkey;
alter table public.ingredient_price_history
  add constraint ingredient_price_history_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists ingredient_price_history_workspace_id_idx
  on public.ingredient_price_history (workspace_id);

-- ---------------------------------------------------------------------------
-- checklist_templates
-- ---------------------------------------------------------------------------
alter table public.checklist_templates
  add column if not exists workspace_id uuid;

update public.checklist_templates t
set workspace_id = v.workspace_id
from public.venues v
where t.venue_id = v.id
  and t.workspace_id is null;

do $$
begin
  if exists (select 1 from public.checklist_templates where workspace_id is null) then
    raise exception 'checklist_templates backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.checklist_templates alter column workspace_id set not null;
alter table public.checklist_templates drop constraint if exists checklist_templates_workspace_id_fkey;
alter table public.checklist_templates
  add constraint checklist_templates_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists checklist_templates_workspace_id_idx
  on public.checklist_templates (workspace_id);
create index if not exists checklist_templates_workspace_id_name_idx
  on public.checklist_templates (workspace_id, name);

-- ---------------------------------------------------------------------------
-- checklist_runs
-- ---------------------------------------------------------------------------
alter table public.checklist_runs
  add column if not exists workspace_id uuid;

update public.checklist_runs r
set workspace_id = v.workspace_id
from public.venues v
where r.venue_id = v.id
  and r.workspace_id is null;

do $$
begin
  if exists (select 1 from public.checklist_runs where workspace_id is null) then
    raise exception 'checklist_runs backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.checklist_runs alter column workspace_id set not null;
alter table public.checklist_runs drop constraint if exists checklist_runs_workspace_id_fkey;
alter table public.checklist_runs
  add constraint checklist_runs_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists checklist_runs_workspace_id_idx on public.checklist_runs (workspace_id);

-- Soften user delete so historical runs stay in the workspace
alter table public.checklist_runs
  drop constraint if exists checklist_runs_user_id_fkey;
alter table public.checklist_runs
  alter column user_id drop not null;
alter table public.checklist_runs
  add constraint checklist_runs_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------------
-- shift_checklist_items
-- ---------------------------------------------------------------------------
alter table public.shift_checklist_items
  add column if not exists workspace_id uuid;

update public.shift_checklist_items sci
set workspace_id = r.workspace_id
from public.checklist_runs r
where sci.run_id = r.id
  and sci.workspace_id is null;

do $$
begin
  if exists (select 1 from public.shift_checklist_items where workspace_id is null) then
    raise exception 'shift_checklist_items backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.shift_checklist_items alter column workspace_id set not null;
alter table public.shift_checklist_items drop constraint if exists shift_checklist_items_workspace_id_fkey;
alter table public.shift_checklist_items
  add constraint shift_checklist_items_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists shift_checklist_items_workspace_id_idx
  on public.shift_checklist_items (workspace_id);

-- ---------------------------------------------------------------------------
-- stock_levels / stock_moves
-- ---------------------------------------------------------------------------
alter table public.stock_levels
  add column if not exists workspace_id uuid;

update public.stock_levels s
set workspace_id = v.workspace_id
from public.venues v
where s.venue_id = v.id
  and s.workspace_id is null;

do $$
begin
  if exists (select 1 from public.stock_levels where workspace_id is null) then
    raise exception 'stock_levels backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.stock_levels alter column workspace_id set not null;
alter table public.stock_levels drop constraint if exists stock_levels_workspace_id_fkey;
alter table public.stock_levels
  add constraint stock_levels_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists stock_levels_workspace_id_idx on public.stock_levels (workspace_id);

alter table public.stock_moves
  add column if not exists workspace_id uuid;

update public.stock_moves s
set workspace_id = v.workspace_id
from public.venues v
where s.venue_id = v.id
  and s.workspace_id is null;

do $$
begin
  if exists (select 1 from public.stock_moves where workspace_id is null) then
    raise exception 'stock_moves backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.stock_moves alter column workspace_id set not null;
alter table public.stock_moves drop constraint if exists stock_moves_workspace_id_fkey;
alter table public.stock_moves
  add constraint stock_moves_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists stock_moves_workspace_id_idx on public.stock_moves (workspace_id);

-- ---------------------------------------------------------------------------
-- schedule_locations (+ children)
-- ---------------------------------------------------------------------------
alter table public.schedule_locations
  add column if not exists workspace_id uuid;

update public.schedule_locations l
set workspace_id = t.workspace_id
from (
  -- Each user's primary owner workspace (earliest membership). Inline instead of
  -- a temp table so the statement works when run on its own (SQL editor).
  select distinct on (wm.user_id) wm.user_id, wm.workspace_id
  from public.workspace_members wm
  where wm.role = 'owner'
  order by wm.user_id, wm.created_at asc, wm.workspace_id
) t
where l.owner_id = t.user_id
  and l.workspace_id is null;

do $$
begin
  if exists (select 1 from public.schedule_locations where workspace_id is null) then
    raise exception 'schedule_locations backfill failed: rows without workspace_id remain';
  end if;
end $$;

alter table public.schedule_locations alter column workspace_id set not null;
alter table public.schedule_locations drop constraint if exists schedule_locations_workspace_id_fkey;
alter table public.schedule_locations
  add constraint schedule_locations_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists schedule_locations_workspace_id_idx
  on public.schedule_locations (workspace_id);

alter table public.schedule_employees
  add column if not exists workspace_id uuid;
update public.schedule_employees e
set workspace_id = l.workspace_id
from public.schedule_locations l
where e.location_id = l.id and e.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_employees where workspace_id is null) then
    raise exception 'schedule_employees backfill failed';
  end if;
end $$;
alter table public.schedule_employees alter column workspace_id set not null;
alter table public.schedule_employees drop constraint if exists schedule_employees_workspace_id_fkey;
alter table public.schedule_employees
  add constraint schedule_employees_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;
create index if not exists schedule_employees_workspace_id_idx
  on public.schedule_employees (workspace_id);

alter table public.schedule_assignments
  add column if not exists workspace_id uuid;
update public.schedule_assignments a
set workspace_id = l.workspace_id
from public.schedule_locations l
where a.location_id = l.id and a.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_assignments where workspace_id is null) then
    raise exception 'schedule_assignments backfill failed';
  end if;
end $$;
alter table public.schedule_assignments alter column workspace_id set not null;
alter table public.schedule_assignments drop constraint if exists schedule_assignments_workspace_id_fkey;
alter table public.schedule_assignments
  add constraint schedule_assignments_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

alter table public.schedule_publications
  add column if not exists workspace_id uuid;
update public.schedule_publications p
set workspace_id = l.workspace_id
from public.schedule_locations l
where p.location_id = l.id and p.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_publications where workspace_id is null) then
    raise exception 'schedule_publications backfill failed';
  end if;
end $$;
alter table public.schedule_publications alter column workspace_id set not null;
alter table public.schedule_publications drop constraint if exists schedule_publications_workspace_id_fkey;
alter table public.schedule_publications
  add constraint schedule_publications_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

alter table public.schedule_requests
  add column if not exists workspace_id uuid;
update public.schedule_requests r
set workspace_id = l.workspace_id
from public.schedule_locations l
where r.location_id = l.id and r.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_requests where workspace_id is null) then
    raise exception 'schedule_requests backfill failed';
  end if;
end $$;
alter table public.schedule_requests alter column workspace_id set not null;
alter table public.schedule_requests drop constraint if exists schedule_requests_workspace_id_fkey;
alter table public.schedule_requests
  add constraint schedule_requests_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

alter table public.schedule_notifications
  add column if not exists workspace_id uuid;
update public.schedule_notifications n
set workspace_id = l.workspace_id
from public.schedule_locations l
where n.location_id = l.id and n.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_notifications where workspace_id is null) then
    raise exception 'schedule_notifications backfill failed';
  end if;
end $$;
alter table public.schedule_notifications alter column workspace_id set not null;
alter table public.schedule_notifications drop constraint if exists schedule_notifications_workspace_id_fkey;
alter table public.schedule_notifications
  add constraint schedule_notifications_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

alter table public.schedule_share_links
  add column if not exists workspace_id uuid;
update public.schedule_share_links s
set workspace_id = l.workspace_id
from public.schedule_locations l
where s.location_id = l.id and s.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_share_links where workspace_id is null) then
    raise exception 'schedule_share_links backfill failed';
  end if;
end $$;
alter table public.schedule_share_links alter column workspace_id set not null;
alter table public.schedule_share_links drop constraint if exists schedule_share_links_workspace_id_fkey;
alter table public.schedule_share_links
  add constraint schedule_share_links_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

alter table public.schedule_copy_undos
  add column if not exists workspace_id uuid;
update public.schedule_copy_undos c
set workspace_id = l.workspace_id
from public.schedule_locations l
where c.location_id = l.id and c.workspace_id is null;
do $$ begin
  if exists (select 1 from public.schedule_copy_undos where workspace_id is null) then
    raise exception 'schedule_copy_undos backfill failed';
  end if;
end $$;
alter table public.schedule_copy_undos alter column workspace_id set not null;
alter table public.schedule_copy_undos drop constraint if exists schedule_copy_undos_workspace_id_fkey;
alter table public.schedule_copy_undos
  add constraint schedule_copy_undos_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces (id) on delete restrict;

-- Integrity: venue owner must be a member of the venue workspace
do $$
begin
  if exists (
    select 1
    from public.venues v
    where not exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = v.workspace_id and wm.user_id = v.owner_id
    )
  ) then
    raise exception 'venue owner is not a member of venue workspace';
  end if;
end $$;
-- END MIGRATION: 20261205120100_workspaces_backfill.sql

-- BEGIN MIGRATION: 20261205120200_workspaces_rls.sql
-- =============================================================================
-- P8 F1 step 3: is_member + workspace-scoped RLS (replaces P1 venue-owner policies)
-- =============================================================================

create or replace function public.workspace_role_rank(p_role text)
returns integer
language sql
immutable
as $$
  select case p_role
    when 'cook' then 1
    when 'chef' then 2
    when 'manager' then 3
    when 'owner' then 4
    else 0
  end;
$$;

revoke all on function public.workspace_role_rank(text) from public;
grant execute on function public.workspace_role_rank(text) to authenticated;

-- True when auth.uid() is a member of p_workspace_id with role rank >= p_min_role.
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
    when auth.uid() is null then false
    else exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = p_workspace_id
        and wm.user_id = auth.uid()
        and public.workspace_role_rank(wm.role) >= public.workspace_role_rank(p_min_role)
    )
  end;
$$;

revoke all on function public.is_member(uuid, text) from public;
grant execute on function public.is_member(uuid, text) to authenticated;

-- List members for a workspace the caller belongs to (avoids recursive RLS on members).
create or replace function public.list_workspace_members(p_workspace_id uuid)
returns table (
  workspace_id uuid,
  user_id uuid,
  role text,
  created_at timestamptz,
  full_name text,
  email text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    wm.workspace_id,
    wm.user_id,
    wm.role,
    wm.created_at,
    coalesce(p.full_name, '') as full_name,
    coalesce(u.email, '') as email
  from public.workspace_members wm
  left join public.profiles p on p.id = wm.user_id
  left join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by public.workspace_role_rank(wm.role) desc, wm.created_at, wm.user_id;
end;
$$;

revoke all on function public.list_workspace_members(uuid) from public;
grant execute on function public.list_workspace_members(uuid) to authenticated;

-- Prevent removing or demoting the last owner
create or replace function public.workspace_members_guard_last_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_owners integer;
begin
  v_workspace := coalesce(old.workspace_id, new.workspace_id);

  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      select count(*)::integer into v_owners
      from public.workspace_members
      where workspace_id = v_workspace and role = 'owner' and user_id <> old.user_id;
      if v_owners < 1 then
        raise exception 'LAST_OWNER' using errcode = 'P0001';
      end if;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.role = 'owner' and new.role is distinct from 'owner' then
    select count(*)::integer into v_owners
    from public.workspace_members
    where workspace_id = v_workspace and role = 'owner' and user_id <> old.user_id;
    if v_owners < 1 then
      raise exception 'LAST_OWNER' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists workspace_members_guard_last_owner on public.workspace_members;
create trigger workspace_members_guard_last_owner
  before update or delete on public.workspace_members
  for each row
  execute function public.workspace_members_guard_last_owner();

-- Signup: profile + workspace + owner membership + default venue
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
  v_workspace_id uuid;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, coalesce(v_full_name, ''))
  on conflict (id) do update
    set full_name = excluded.full_name,
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name;

  select wm.workspace_id into v_workspace_id
  from public.workspace_members wm
  where wm.user_id = new.id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name)
    values ('Moja kuhinja')
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner')
    on conflict do nothing;
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  select new.id, coalesce(v_venue_name, 'Moj lokal'), v_workspace_id
  where not exists (
    select 1 from public.venues v where v.owner_id = new.id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to postgres, service_role;

-- Keep workspace_id in sync when inserting venue-scoped rows
create or replace function public.set_workspace_id_from_venue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select v.workspace_id into new.workspace_id
    from public.venues v
    where v.id = new.venue_id;
  end if;
  return new;
end;
$$;

drop trigger if exists ingredients_set_workspace on public.ingredients;
create trigger ingredients_set_workspace
  before insert on public.ingredients
  for each row execute function public.set_workspace_id_from_venue();

drop trigger if exists recipes_set_workspace on public.recipes;
create trigger recipes_set_workspace
  before insert on public.recipes
  for each row execute function public.set_workspace_id_from_venue();

drop trigger if exists checklist_templates_set_workspace on public.checklist_templates;
create trigger checklist_templates_set_workspace
  before insert on public.checklist_templates
  for each row execute function public.set_workspace_id_from_venue();

drop trigger if exists checklist_runs_set_workspace on public.checklist_runs;
create trigger checklist_runs_set_workspace
  before insert on public.checklist_runs
  for each row execute function public.set_workspace_id_from_venue();

drop trigger if exists stock_levels_set_workspace on public.stock_levels;
create trigger stock_levels_set_workspace
  before insert on public.stock_levels
  for each row execute function public.set_workspace_id_from_venue();

drop trigger if exists stock_moves_set_workspace on public.stock_moves;
create trigger stock_moves_set_workspace
  before insert on public.stock_moves
  for each row execute function public.set_workspace_id_from_venue();

create or replace function public.set_workspace_id_from_recipe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select r.workspace_id into new.workspace_id
    from public.recipes r where r.id = new.recipe_id;
  end if;
  return new;
end;
$$;

drop trigger if exists recipe_items_set_workspace on public.recipe_items;
create trigger recipe_items_set_workspace
  before insert on public.recipe_items
  for each row execute function public.set_workspace_id_from_recipe();

create or replace function public.set_workspace_id_from_ingredient()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select i.workspace_id into new.workspace_id
    from public.ingredients i where i.id = new.ingredient_id;
  end if;
  return new;
end;
$$;

drop trigger if exists ingredient_price_history_set_workspace on public.ingredient_price_history;
create trigger ingredient_price_history_set_workspace
  before insert on public.ingredient_price_history
  for each row execute function public.set_workspace_id_from_ingredient();

create or replace function public.set_workspace_id_from_run()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select r.workspace_id into new.workspace_id
    from public.checklist_runs r where r.id = new.run_id;
  end if;
  return new;
end;
$$;

drop trigger if exists shift_checklist_items_set_workspace on public.shift_checklist_items;
create trigger shift_checklist_items_set_workspace
  before insert on public.shift_checklist_items
  for each row execute function public.set_workspace_id_from_run();

create or replace function public.set_workspace_id_from_schedule_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select l.workspace_id into new.workspace_id
    from public.schedule_locations l where l.id = new.location_id;
  end if;
  return new;
end;
$$;

drop trigger if exists schedule_employees_set_workspace on public.schedule_employees;
create trigger schedule_employees_set_workspace
  before insert on public.schedule_employees
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_assignments_set_workspace on public.schedule_assignments;
create trigger schedule_assignments_set_workspace
  before insert on public.schedule_assignments
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_publications_set_workspace on public.schedule_publications;
create trigger schedule_publications_set_workspace
  before insert on public.schedule_publications
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_requests_set_workspace on public.schedule_requests;
create trigger schedule_requests_set_workspace
  before insert on public.schedule_requests
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_notifications_set_workspace on public.schedule_notifications;
create trigger schedule_notifications_set_workspace
  before insert on public.schedule_notifications
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_share_links_set_workspace on public.schedule_share_links;
create trigger schedule_share_links_set_workspace
  before insert on public.schedule_share_links
  for each row execute function public.set_workspace_id_from_schedule_location();

drop trigger if exists schedule_copy_undos_set_workspace on public.schedule_copy_undos;
create trigger schedule_copy_undos_set_workspace
  before insert on public.schedule_copy_undos
  for each row execute function public.set_workspace_id_from_schedule_location();

create or replace function public.set_venue_workspace_from_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select wm.workspace_id into new.workspace_id
    from public.workspace_members wm
    where wm.user_id = new.owner_id and wm.role = 'owner'
    order by wm.created_at
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists venues_set_workspace on public.venues;
create trigger venues_set_workspace
  before insert on public.venues
  for each row execute function public.set_venue_workspace_from_owner();

create or replace function public.set_schedule_location_workspace_from_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.workspace_id is null then
    select wm.workspace_id into new.workspace_id
    from public.workspace_members wm
    where wm.user_id = new.owner_id and wm.role = 'owner'
    order by wm.created_at
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists schedule_locations_set_workspace on public.schedule_locations;
create trigger schedule_locations_set_workspace
  before insert on public.schedule_locations
  for each row execute function public.set_schedule_location_workspace_from_owner();

-- ---------------------------------------------------------------------------
-- restock_ingredient: require chef+ membership
-- ---------------------------------------------------------------------------
create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_workspace uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  if round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  select workspace_id into v_workspace
  from public.ingredients
  where id = p_ingredient_id;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
  values (p_ingredient_id, p_new_price, v_row.workspace_id);

  return v_row;
end;
$$;

revoke all on function public.restock_ingredient(uuid, numeric, text) from public;
grant execute on function public.restock_ingredient(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Workspace table policies (no is_member recursion on workspace_members)
-- ---------------------------------------------------------------------------
drop policy if exists workspaces_select_member on public.workspaces;
drop policy if exists workspaces_insert_authenticated on public.workspaces;
drop policy if exists workspaces_update_manager on public.workspaces;
drop policy if exists workspaces_delete_owner on public.workspaces;

create policy workspaces_select_member
  on public.workspaces for select to authenticated
  using (public.is_member(id, 'cook'));

create policy workspaces_insert_authenticated
  on public.workspaces for insert to authenticated
  with check (auth.uid() is not null);

create policy workspaces_update_manager
  on public.workspaces for update to authenticated
  using (public.is_member(id, 'manager'))
  with check (public.is_member(id, 'manager'));

create policy workspaces_delete_owner
  on public.workspaces for delete to authenticated
  using (public.is_member(id, 'owner'));

drop policy if exists workspace_members_select_own on public.workspace_members;
drop policy if exists workspace_members_insert_manager on public.workspace_members;
drop policy if exists workspace_members_update_manager on public.workspace_members;
drop policy if exists workspace_members_delete_manager on public.workspace_members;

-- CRITICAL: select only own rows to avoid is_member recursion
create policy workspace_members_select_own
  on public.workspace_members for select to authenticated
  using (user_id = auth.uid());

create policy workspace_members_insert_manager
  on public.workspace_members for insert to authenticated
  with check (
    -- bootstrap: first owner row for self
    (user_id = auth.uid() and role = 'owner')
    or exists (
      select 1 from public.workspace_members me
      where me.workspace_id = workspace_members.workspace_id
        and me.user_id = auth.uid()
        and public.workspace_role_rank(me.role) >= public.workspace_role_rank('manager')
    )
  );

create policy workspace_members_update_manager
  on public.workspace_members for update to authenticated
  using (
    exists (
      select 1 from public.workspace_members me
      where me.workspace_id = workspace_members.workspace_id
        and me.user_id = auth.uid()
        and (
          me.role = 'owner'
          or (me.role = 'manager' and workspace_members.role in ('chef', 'cook'))
        )
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members me
      where me.workspace_id = workspace_members.workspace_id
        and me.user_id = auth.uid()
        and (
          me.role = 'owner'
          or (me.role = 'manager' and workspace_members.role in ('chef', 'cook', 'manager'))
        )
    )
  );

create policy workspace_members_delete_manager
  on public.workspace_members for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.workspace_members me
      where me.workspace_id = workspace_members.workspace_id
        and me.user_id = auth.uid()
        and (
          me.role = 'owner'
          or (me.role = 'manager' and workspace_members.role in ('chef', 'cook'))
        )
    )
  );

drop policy if exists workspace_invites_select_manager on public.workspace_invites;
drop policy if exists workspace_invites_insert_manager on public.workspace_invites;
drop policy if exists workspace_invites_update_manager on public.workspace_invites;
drop policy if exists workspace_invites_delete_manager on public.workspace_invites;

create policy workspace_invites_select_manager
  on public.workspace_invites for select to authenticated
  using (public.is_member(workspace_id, 'manager'));

create policy workspace_invites_insert_manager
  on public.workspace_invites for insert to authenticated
  with check (public.is_member(workspace_id, 'manager'));

create policy workspace_invites_update_manager
  on public.workspace_invites for update to authenticated
  using (public.is_member(workspace_id, 'manager'))
  with check (public.is_member(workspace_id, 'manager'));

create policy workspace_invites_delete_manager
  on public.workspace_invites for delete to authenticated
  using (public.is_member(workspace_id, 'manager'));

-- ---------------------------------------------------------------------------
-- Replace domain table policies (P1 venue-owner → workspace is_member)
-- ---------------------------------------------------------------------------

-- venues
drop policy if exists "Owners can select own venues" on public.venues;
drop policy if exists "Owners can insert own venues" on public.venues;
drop policy if exists "Owners can update own venues" on public.venues;
drop policy if exists "Owners can delete own venues" on public.venues;

create policy venues_select_member on public.venues
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

create policy venues_insert_manager on public.venues
  for insert to authenticated
  with check (public.is_member(workspace_id, 'manager') and owner_id = auth.uid());

create policy venues_update_manager on public.venues
  for update to authenticated
  using (public.is_member(workspace_id, 'manager'))
  with check (public.is_member(workspace_id, 'manager'));

create policy venues_delete_owner on public.venues
  for delete to authenticated
  using (public.is_member(workspace_id, 'owner'));

-- ingredients
drop policy if exists "Owners can select venue ingredients" on public.ingredients;
drop policy if exists "Owners can insert venue ingredients" on public.ingredients;
drop policy if exists "Owners can update venue ingredients" on public.ingredients;
drop policy if exists "Owners can delete venue ingredients" on public.ingredients;

create policy ingredients_select_member on public.ingredients
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy ingredients_insert_chef on public.ingredients
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy ingredients_update_chef on public.ingredients
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy ingredients_delete_chef on public.ingredients
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- ingredient_price_history
drop policy if exists "Owners can select ingredient price history" on public.ingredient_price_history;
drop policy if exists "Owners can insert ingredient price history" on public.ingredient_price_history;
drop policy if exists "Owners can update ingredient price history" on public.ingredient_price_history;
drop policy if exists "Owners can delete ingredient price history" on public.ingredient_price_history;

create policy ingredient_price_history_select_member on public.ingredient_price_history
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy ingredient_price_history_insert_chef on public.ingredient_price_history
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy ingredient_price_history_update_chef on public.ingredient_price_history
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy ingredient_price_history_delete_chef on public.ingredient_price_history
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- recipes
drop policy if exists "Owners can select venue recipes" on public.recipes;
drop policy if exists "Owners can insert venue recipes" on public.recipes;
drop policy if exists "Owners can update venue recipes" on public.recipes;
drop policy if exists "Owners can delete venue recipes" on public.recipes;

create policy recipes_select_member on public.recipes
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy recipes_insert_chef on public.recipes
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy recipes_update_chef on public.recipes
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy recipes_delete_chef on public.recipes
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- recipe_items
drop policy if exists "Owners can select recipe items" on public.recipe_items;
drop policy if exists "Owners can insert recipe items" on public.recipe_items;
drop policy if exists "Owners can update recipe items" on public.recipe_items;
drop policy if exists "Owners can delete recipe items" on public.recipe_items;

create policy recipe_items_select_member on public.recipe_items
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy recipe_items_insert_chef on public.recipe_items
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy recipe_items_update_chef on public.recipe_items
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy recipe_items_delete_chef on public.recipe_items
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- checklist_templates
drop policy if exists "Owners can select venue checklist templates" on public.checklist_templates;
drop policy if exists "Owners can insert venue checklist templates" on public.checklist_templates;
drop policy if exists "Owners can update venue checklist templates" on public.checklist_templates;
drop policy if exists "Owners can delete venue checklist templates" on public.checklist_templates;

create policy checklist_templates_select_member on public.checklist_templates
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy checklist_templates_insert_chef on public.checklist_templates
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy checklist_templates_update_chef on public.checklist_templates
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy checklist_templates_delete_chef on public.checklist_templates
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- checklist_runs: members can read; cook inserts/updates own run; chef deletes
drop policy if exists "Owners can select own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can insert own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can update own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can delete own checklist runs" on public.checklist_runs;

create policy checklist_runs_select_member on public.checklist_runs
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy checklist_runs_insert_cook on public.checklist_runs
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and user_id = auth.uid()
  );
create policy checklist_runs_update_cook on public.checklist_runs
  for update to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and (user_id = auth.uid() or public.is_member(workspace_id, 'chef'))
  )
  with check (
    public.is_member(workspace_id, 'cook')
    and (user_id = auth.uid() or public.is_member(workspace_id, 'chef'))
  );
create policy checklist_runs_delete_chef on public.checklist_runs
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- shift_checklist_items: cook can toggle items in workspace runs
drop policy if exists "Owners manage own shift checklist items" on public.shift_checklist_items;

create policy shift_checklist_items_select_member on public.shift_checklist_items
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy shift_checklist_items_insert_cook on public.shift_checklist_items
  for insert to authenticated with check (public.is_member(workspace_id, 'cook'));
create policy shift_checklist_items_update_cook on public.shift_checklist_items
  for update to authenticated
  using (public.is_member(workspace_id, 'cook'))
  with check (public.is_member(workspace_id, 'cook'));
create policy shift_checklist_items_delete_chef on public.shift_checklist_items
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- stock_levels
drop policy if exists "Owners can select venue stock levels" on public.stock_levels;
drop policy if exists "Owners can insert venue stock levels" on public.stock_levels;
drop policy if exists "Owners can update venue stock levels" on public.stock_levels;
drop policy if exists "Owners can delete venue stock levels" on public.stock_levels;

create policy stock_levels_select_member on public.stock_levels
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy stock_levels_insert_chef on public.stock_levels
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy stock_levels_update_chef on public.stock_levels
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
create policy stock_levels_delete_chef on public.stock_levels
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

-- stock_moves
drop policy if exists "Owners can select venue stock moves" on public.stock_moves;
drop policy if exists "Owners can insert venue stock moves" on public.stock_moves;
drop policy if exists "Owners can update venue stock moves" on public.stock_moves;
drop policy if exists "Owners can delete venue stock moves" on public.stock_moves;

create policy stock_moves_select_member on public.stock_moves
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy stock_moves_insert_chef on public.stock_moves
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy stock_moves_update_chef on public.stock_moves
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));

-- Member-limit helper used by app + accept path
create or replace function public.workspace_member_seat_count(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (
    (select count(*)::integer from public.workspace_members where workspace_id = p_workspace_id)
    + (select count(*)::integer from public.workspace_invites
       where workspace_id = p_workspace_id
         and accepted_at is null
         and expires_at > now())
  );
$$;

revoke all on function public.workspace_member_seat_count(uuid) from public;
grant execute on function public.workspace_member_seat_count(uuid) to authenticated;

-- Entitlements: add members limit (Free 1, Starter 3, Pro 10)
create or replace function public.get_entitlements(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  entitlement record;
  effective text;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  member_limit := case effective
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free', 'schedule', effective <> 'free',
      'priceHistory', effective = 'pro', 'foodCostVariance', effective = 'pro',
      'basicReports', effective = 'pro', 'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free', 'stockRestock', effective <> 'free',
      'stockInventory', effective = 'pro',
      'teamMembers', effective <> 'free'
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when effective <> 'pro' then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1,
      'members', member_limit
    )
  );
end
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
-- END MIGRATION: 20261205120200_workspaces_rls.sql

-- BEGIN MIGRATION: 20261205120300_workspace_invite_lookup.sql
-- =============================================================================
-- Invite lookup / accept helpers (invitee is not yet a workspace member)
-- =============================================================================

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

revoke all on function public.lookup_workspace_invite(text) from public;
grant execute on function public.lookup_workspace_invite(text) to authenticated;

-- Atomic accept: claim invite + insert membership in one definer transaction.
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
  v_owner uuid;
  v_plan text;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select * into v_invite
  from public.workspace_invites i
  where i.token_hash = p_token_hash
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

  select wm.user_id into v_owner
  from public.workspace_members wm
  where wm.workspace_id = v_invite.workspace_id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_limit := case v_plan
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  v_seats := public.workspace_member_seat_count(v_invite.workspace_id);
  if v_seats >= v_limit then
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

revoke all on function public.accept_workspace_invite(text) from public;
grant execute on function public.accept_workspace_invite(text) to authenticated;
-- END MIGRATION: 20261205120300_workspace_invite_lookup.sql

-- BEGIN MIGRATION: 20261205120400_billing_advanced_plan.sql
-- =============================================================================
-- Advanced plan support + entitlement ranking/features for paid tiers
-- Premium checkout writes plan_key from Paddle price IDs (starter|pro|advanced).
-- Without these constraints/features, Advanced purchases fail and Pro+ gates miss.
-- =============================================================================

-- Allow Advanced on subscription snapshots and paid-access holdovers.
alter table public.subscriptions
  drop constraint if exists subscriptions_plan_key_check;
alter table public.subscriptions
  add constraint subscriptions_plan_key_check
  check (plan_key in ('free', 'starter', 'pro', 'advanced'));

alter table public.subscriptions
  drop constraint if exists subscriptions_paid_access_plan_check;
alter table public.subscriptions
  add constraint subscriptions_paid_access_plan_check
  check (paid_access_plan is null or paid_access_plan in ('starter', 'pro', 'advanced'));

-- Profile projection used by legacy guards and settings UI.
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'starter', 'pro', 'premium', 'team', 'business', 'advanced'));

-- Rank Advanced above Pro so the best active entitlement wins.
create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select case
    when s.status in ('active', 'trialing') and s.paid_access_until > now()
      then coalesce(s.paid_access_plan, s.plan_key)
    when s.status in ('active', 'trialing') or timing.in_grace then s.plan_key
    else 'free'
  end as plan, s, timing.in_grace and s.plan_key <> 'free'
  from public.subscriptions s
  cross join lateral (
    select coalesce(s.status = 'past_due' and now() >= s.current_period_end
      and now() < s.current_period_end + interval '168 hours', false) as in_grace
  ) timing
  where s.user_id = p_user_id and s.paddle_subscription_id is not null
  order by
    case when s.status in ('active', 'trialing') and s.paid_access_until > now()
      then case s.paid_access_plan
        when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end
      when s.status in ('active', 'trialing') or timing.in_grace
      then case s.plan_key
        when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end
      else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;

revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

create or replace function public.schedule_rank(p_owner uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case (select plan from public.billing_entitlement_row(p_owner))
    when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end
$$;
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;

-- Pro features for Pro + Advanced; multi-location + 10 seats for Advanced.
create or replace function public.get_entitlements(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  entitlement record;
  effective text;
  pro_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced');
  member_limit := case effective
    when 'advanced' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free'
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'advanced' then null else 1 end,
      'members', member_limit
    )
  );
end
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

-- Direct stock inserts: Advanced has the same paid stock rights as Pro.
drop policy if exists stock_moves_check_billing on public.stock_moves;
create policy stock_moves_check_billing on public.stock_moves as restrictive
  for insert to authenticated with check (
    (type <> 'otpis' or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'advanced'))
    and (type <> 'korekcija' or (select public.effective_owner_plan(auth.uid())) in ('pro', 'advanced'))
    and (type <> 'dopuna' or unit_cost is null
      or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'advanced'))
  );

-- Invite accept seat caps must match get_entitlements members limit.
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
  v_owner uuid;
  v_plan text;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_email = '' then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select * into v_invite
  from public.workspace_invites i
  where i.token_hash = p_token_hash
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

  select wm.user_id into v_owner
  from public.workspace_members wm
  where wm.workspace_id = v_invite.workspace_id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_limit := case v_plan
    when 'advanced' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  v_seats := public.workspace_member_seat_count(v_invite.workspace_id);
  if v_seats >= v_limit then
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

revoke all on function public.accept_workspace_invite(text) from public;
grant execute on function public.accept_workspace_invite(text) to authenticated;
-- END MIGRATION: 20261205120400_billing_advanced_plan.sql

-- BEGIN MIGRATION: 20261206120000_allergens.sql
-- =============================================================================
-- P8 F2: EU 1169/2011 allergen matrix for ingredients + recipe aggregation
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Feature gate: workspace owner plan (Pro / Advanced)
-- Uses billing_entitlement_row (same source as get_entitlements), not the
-- auth-bound RPC, so RLS and SECURITY DEFINER paths can evaluate it.
-- ---------------------------------------------------------------------------
create or replace function public.workspace_has_feature(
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
  v_pro_plus boolean;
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'advanced');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_pro_plus
    when 'foodCostVariance' then v_pro_plus
    when 'basicReports' then v_pro_plus
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_pro_plus
    when 'teamMembers' then v_plan <> 'free'
    else false
  end;
end;
$$;

revoke all on function public.workspace_has_feature(uuid, text) from public;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated;
-- anon may call only through published_recipe_allergens (separate migration)

-- Keep get_entitlements feature map in sync (allergens = Pro+)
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
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced');
  member_limit := case effective
    when 'advanced' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'advanced' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ingredient_allergens
-- ---------------------------------------------------------------------------
create table if not exists public.ingredient_allergens (
  ingredient_id uuid not null
    references public.ingredients (id) on delete cascade,
  allergen_code text not null,
  presence text not null default 'contains',
  primary key (ingredient_id, allergen_code),
  constraint ingredient_allergens_code_check check (
    allergen_code in (
      'gluten',
      'rakovi',
      'jaja',
      'riba',
      'kikiriki',
      'soja',
      'mleko',
      'orasasti_plodovi',
      'celer',
      'senf',
      'susam',
      'sumpor_dioksid',
      'lupina',
      'mekusci'
    )
  ),
  constraint ingredient_allergens_presence_check check (
    presence in ('contains', 'trace')
  )
);

create index if not exists idx_ingredient_allergens_code
  on public.ingredient_allergens (allergen_code, ingredient_id);

alter table public.ingredient_allergens enable row level security;

revoke all on table public.ingredient_allergens from anon, authenticated;
grant select, insert, update, delete on table public.ingredient_allergens to authenticated;

drop policy if exists ingredient_allergens_select_member on public.ingredient_allergens;
drop policy if exists ingredient_allergens_insert_chef on public.ingredient_allergens;
drop policy if exists ingredient_allergens_update_chef on public.ingredient_allergens;
drop policy if exists ingredient_allergens_delete_chef on public.ingredient_allergens;

-- Select: cook+ membership AND workspace owner has allergens feature
create policy ingredient_allergens_select_member
  on public.ingredient_allergens
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_member(i.workspace_id, 'cook')
        and public.workspace_has_feature(i.workspace_id, 'allergens')
    )
  );

create policy ingredient_allergens_insert_chef
  on public.ingredient_allergens
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_member(i.workspace_id, 'chef')
        and public.workspace_has_feature(i.workspace_id, 'allergens')
    )
  );

create policy ingredient_allergens_update_chef
  on public.ingredient_allergens
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_member(i.workspace_id, 'chef')
        and public.workspace_has_feature(i.workspace_id, 'allergens')
    )
  )
  with check (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_member(i.workspace_id, 'chef')
        and public.workspace_has_feature(i.workspace_id, 'allergens')
    )
  );

create policy ingredient_allergens_delete_chef
  on public.ingredient_allergens
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.ingredients i
      where i.id = ingredient_id
        and public.is_member(i.workspace_id, 'chef')
        and public.workspace_has_feature(i.workspace_id, 'allergens')
    )
  );

-- ---------------------------------------------------------------------------
-- recipe_allergens view (security_invoker — requires PostgreSQL 15+)
-- Aggregates via recipe_items (this schema name; not recipe_ingredients).
-- ---------------------------------------------------------------------------
drop view if exists public.recipe_allergens;

create view public.recipe_allergens
with (security_invoker = true)
as
select
  r.workspace_id,
  ri.recipe_id,
  ia.allergen_code,
  case
    when bool_or(ia.presence = 'contains') then 'contains'
    else 'trace'
  end as presence
from public.recipes r
join public.recipe_items ri on ri.recipe_id = r.id
join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
group by r.workspace_id, ri.recipe_id, ia.allergen_code;

revoke all on table public.recipe_allergens from anon, public;
grant select on table public.recipe_allergens to authenticated;

-- ---------------------------------------------------------------------------
-- set_ingredient_allergens RPC — replace set in one transaction
-- ---------------------------------------------------------------------------
create or replace function public.set_ingredient_allergens(
  p_ingredient_id uuid,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_workspace uuid;
  v_item jsonb;
  v_code text;
  v_presence text;
  v_best jsonb := '{}'::jsonb;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 14 then
    raise exception 'TOO_MANY_ITEMS' using errcode = '22023';
  end if;

  select i.workspace_id into v_workspace
  from public.ingredients i
  where i.id = p_ingredient_id;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'allergens') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Dedupe: contains wins over trace for the same code
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'INVALID_ITEM' using errcode = '22023';
    end if;

    v_code := v_item ->> 'code';
    v_presence := coalesce(v_item ->> 'presence', 'contains');

    if v_code is null or v_code not in (
      'gluten', 'rakovi', 'jaja', 'riba', 'kikiriki', 'soja', 'mleko',
      'orasasti_plodovi', 'celer', 'senf', 'susam', 'sumpor_dioksid',
      'lupina', 'mekusci'
    ) then
      raise exception 'INVALID_ALLERGEN_CODE' using errcode = '22023';
    end if;

    if v_presence not in ('contains', 'trace') then
      raise exception 'INVALID_PRESENCE' using errcode = '22023';
    end if;

    if v_best ? v_code then
      if (v_best ->> v_code) = 'trace' and v_presence = 'contains' then
        v_best := jsonb_set(v_best, array[v_code], to_jsonb(v_presence));
      end if;
    else
      v_best := v_best || jsonb_build_object(v_code, v_presence);
    end if;
  end loop;

  delete from public.ingredient_allergens
  where ingredient_id = p_ingredient_id;

  insert into public.ingredient_allergens (ingredient_id, allergen_code, presence)
  select
    p_ingredient_id,
    key,
    value #>> '{}'
  from jsonb_each(v_best);
end;
$$;

revoke all on function public.set_ingredient_allergens(uuid, jsonb) from public;
grant execute on function public.set_ingredient_allergens(uuid, jsonb) to authenticated;
-- END MIGRATION: 20261206120000_allergens.sql

-- BEGIN MIGRATION: 20261206120100_recipe_public_allergens.sql
-- =============================================================================
-- P8 F2 optional: public allergen display flags + SECURITY DEFINER reader
-- =============================================================================

alter table public.recipes
  add column if not exists published boolean not null default false;

alter table public.recipes
  add column if not exists show_allergens_public boolean not null default false;

comment on column public.recipes.published is
  'When true, recipe may be shown on a public page (owner opt-in).';
comment on column public.recipes.show_allergens_public is
  'When true with published + Pro allergens feature, public allergen list is allowed.';

-- Public reader: no service role from the app; does not expose the view to anon.
-- Aggregates from base tables inside SECURITY DEFINER (view is security_invoker
-- and would hide rows from anon via RLS).
create or replace function public.published_recipe_allergens(p_recipe_id uuid)
returns table (
  allergen_code text,
  presence text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_published boolean;
  v_show boolean;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.published, r.show_allergens_public
  into v_workspace, v_published, v_show
  from public.recipes r
  where r.id = p_recipe_id;

  if v_workspace is null then
    return;
  end if;

  if not coalesce(v_published, false) then
    return;
  end if;

  if not coalesce(v_show, false) then
    return;
  end if;

  if not public.workspace_has_feature(v_workspace, 'allergens') then
    return;
  end if;

  return query
  select
    ia.allergen_code,
    case
      when bool_or(ia.presence = 'contains') then 'contains'
      else 'trace'
    end as presence
  from public.recipe_items ri
  join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
  where ri.recipe_id = p_recipe_id
  group by ia.allergen_code
  order by ia.allergen_code;
end;
$$;

revoke all on function public.published_recipe_allergens(uuid) from public;
grant execute on function public.published_recipe_allergens(uuid) to anon, authenticated;
-- END MIGRATION: 20261206120100_recipe_public_allergens.sql

-- BEGIN MIGRATION: 20261207120000_food_cost_alerts_schema.sql
-- =============================================================================
-- P8 F3: food cost alerts — schema (recipes targets, snapshot, alerts, digest)
-- =============================================================================

-- Target food cost % (default 30) and net selling price (without VAT).
alter table public.recipes
  add column if not exists target_food_cost_pct numeric(5, 2) not null default 30;

alter table public.recipes
  drop constraint if exists recipes_target_food_cost_pct_check;

alter table public.recipes
  add constraint recipes_target_food_cost_pct_check
  check (target_food_cost_pct > 0 and target_food_cost_pct <= 100);

alter table public.recipes
  add column if not exists selling_price_net numeric(12, 2);

alter table public.recipes
  drop constraint if exists recipes_selling_price_net_check;

alter table public.recipes
  add constraint recipes_selling_price_net_check
  check (selling_price_net is null or selling_price_net > 0);

-- Backfill net price from legacy selling_price when positive.
update public.recipes
set selling_price_net = selling_price
where selling_price_net is null
  and selling_price is not null
  and selling_price > 0;

-- ---------------------------------------------------------------------------
-- recipe_cost_snapshot (table preferred over matview — see docs/food-cost-alerts.md)
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_cost_snapshot (
  recipe_id uuid primary key references public.recipes (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  portion_cost numeric(14, 6) not null,
  selling_price_net numeric(12, 2),
  food_cost_pct numeric(10, 4),
  target_food_cost_pct numeric(5, 2) not null default 30,
  computed_at timestamptz not null default now(),
  constraint recipe_cost_snapshot_portion_cost_nonnegative check (portion_cost >= 0),
  constraint recipe_cost_snapshot_food_cost_pct_check
    check (food_cost_pct is null or food_cost_pct >= 0)
);

create unique index if not exists recipe_cost_snapshot_recipe_id_uidx
  on public.recipe_cost_snapshot (recipe_id);

create index if not exists recipe_cost_snapshot_workspace_over_target_idx
  on public.recipe_cost_snapshot (workspace_id, food_cost_pct desc)
  where food_cost_pct is not null;

alter table public.recipe_cost_snapshot enable row level security;

revoke all on table public.recipe_cost_snapshot from anon, authenticated;
grant select on table public.recipe_cost_snapshot to authenticated;

drop policy if exists recipe_cost_snapshot_select_member on public.recipe_cost_snapshot;
create policy recipe_cost_snapshot_select_member
  on public.recipe_cost_snapshot
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

-- Writes only via SECURITY DEFINER helpers / service role.
revoke insert, update, delete on table public.recipe_cost_snapshot from authenticated;

-- ---------------------------------------------------------------------------
-- alerts
-- ---------------------------------------------------------------------------
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null,
  subject_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint alerts_kind_check check (kind in ('food_cost_over_target')),
  constraint alerts_payload_object check (jsonb_typeof(payload) = 'object')
);

-- One unread alert per kind+subject.
create unique index if not exists alerts_active_kind_subject_uidx
  on public.alerts (kind, subject_id)
  where read_at is null;

create index if not exists alerts_workspace_created_at_idx
  on public.alerts (workspace_id, created_at desc);

create index if not exists alerts_workspace_unread_idx
  on public.alerts (workspace_id)
  where read_at is null;

alter table public.alerts enable row level security;

revoke all on table public.alerts from anon, authenticated;
grant select on table public.alerts to authenticated;
-- read_at updates go through mark_alert_read RPC (no direct update grant).

drop policy if exists alerts_select_member on public.alerts;
create policy alerts_select_member
  on public.alerts
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

-- ---------------------------------------------------------------------------
-- digest_runs (idempotent daily digest per workspace)
-- ---------------------------------------------------------------------------
create table if not exists public.digest_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_date date not null,
  sent_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb,
  constraint digest_runs_workspace_run_date_unique unique (workspace_id, run_date)
);

create index if not exists digest_runs_workspace_id_idx
  on public.digest_runs (workspace_id, run_date desc);

alter table public.digest_runs enable row level security;

revoke all on table public.digest_runs from anon, authenticated;
-- service_role / security definer only

grant select on table public.digest_runs to authenticated;
drop policy if exists digest_runs_select_manager on public.digest_runs;
create policy digest_runs_select_manager
  on public.digest_runs
  for select to authenticated
  using (public.is_member(workspace_id, 'manager'));
-- END MIGRATION: 20261207120000_food_cost_alerts_schema.sql

-- BEGIN MIGRATION: 20261207120100_food_cost_alerts_functions.sql
-- =============================================================================
-- P8 F3: food cost calc helpers, snapshot refresh, alerts, restock hook
-- Mirrors lib/calc/foodcost.ts line math (normalize + waste + portion / portions).
-- =============================================================================

-- Unit family + normalize quantity into price unit (same rules as TypeScript).
create or replace function public.calc_unit_family(p_unit text)
returns text
language sql
immutable
as $$
  select case p_unit
    when 'g' then 'mass'
    when 'kg' then 'mass'
    when 'ml' then 'volume'
    when 'l' then 'volume'
    when 'kom' then 'kom'
    when 'pak' then 'pak'
    else null
  end;
$$;

create or replace function public.calc_to_base(p_quantity numeric, p_unit text)
returns numeric
language sql
immutable
as $$
  select case p_unit
    when 'g' then p_quantity / 1000
    when 'kg' then p_quantity
    when 'ml' then p_quantity / 1000
    when 'l' then p_quantity
    when 'kom' then p_quantity
    when 'pak' then p_quantity
    else null
  end;
$$;

create or replace function public.normalize_quantity_to_price_unit(
  p_quantity numeric,
  p_from_unit text,
  p_to_unit text
)
returns numeric
language plpgsql
immutable
as $$
declare
  v_from_family text;
  v_to_family text;
  v_from_base numeric;
  v_to_base numeric;
begin
  if p_quantity is null or p_from_unit is null or p_to_unit is null then
    return null;
  end if;
  if p_quantity <> p_quantity then -- NaN guard
    return null;
  end if;

  v_from_family := public.calc_unit_family(p_from_unit);
  v_to_family := public.calc_unit_family(p_to_unit);
  if v_from_family is null or v_to_family is null or v_from_family is distinct from v_to_family then
    return null;
  end if;

  v_from_base := public.calc_to_base(p_quantity, p_from_unit);
  v_to_base := public.calc_to_base(1, p_to_unit);
  if v_from_base is null or v_to_base is null or v_to_base = 0 then
    return null;
  end if;

  return v_from_base / v_to_base;
end;
$$;

-- Single line cost. Returns null when unpriced / invalid (do not treat as 0).
create or replace function public.calc_line_cost(
  p_quantity numeric,
  p_quantity_unit text,
  p_price numeric,
  p_price_unit text,
  p_loss_percent numeric
)
returns numeric
language plpgsql
immutable
as $$
declare
  v_qty numeric;
  v_unit_price numeric;
begin
  if p_quantity is null or p_quantity <= 0 then
    return 0;
  end if;
  if p_price is null then
    return null;
  end if;
  if p_price < 0 then
    return null;
  end if;
  if p_loss_percent is null or p_loss_percent < 0 or p_loss_percent >= 100 then
    return null;
  end if;

  v_qty := public.normalize_quantity_to_price_unit(p_quantity, p_quantity_unit, p_price_unit);
  if v_qty is null then
    return null;
  end if;

  v_unit_price := p_price / (1 - p_loss_percent / 100);
  return v_qty * v_unit_price;
end;
$$;

revoke all on function public.calc_unit_family(text) from public;
revoke all on function public.calc_to_base(numeric, text) from public;
revoke all on function public.normalize_quantity_to_price_unit(numeric, text, text) from public;
revoke all on function public.calc_line_cost(numeric, text, numeric, text, numeric) from public;
grant execute on function public.calc_unit_family(text) to authenticated;
grant execute on function public.calc_to_base(numeric, text) to authenticated;
grant execute on function public.normalize_quantity_to_price_unit(numeric, text, text) to authenticated;
grant execute on function public.calc_line_cost(numeric, text, numeric, text, numeric) to authenticated;

-- Refresh one recipe snapshot. Returns food_cost_pct (nullable).
-- p_old_food_cost_pct OUT via table return for threshold logic.
create or replace function public.refresh_recipe_cost_snapshot(p_recipe_id uuid)
returns table (
  recipe_id uuid,
  workspace_id uuid,
  portion_cost numeric,
  selling_price_net numeric,
  food_cost_pct numeric,
  target_food_cost_pct numeric,
  old_food_cost_pct numeric,
  skipped boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_portions numeric;
  v_selling numeric;
  v_target numeric;
  v_name text;
  v_old_pct numeric;
  v_batch numeric := 0;
  v_line numeric;
  v_has_items boolean := false;
  v_portion numeric;
  v_pct numeric;
  r record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.portions, r.selling_price_net, r.target_food_cost_pct, r.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes r
  where r.id = p_recipe_id;

  if v_workspace is null then
    return;
  end if;

  select s.food_cost_pct into v_old_pct
  from public.recipe_cost_snapshot s
  where s.recipe_id = p_recipe_id;

  if v_portions is null or v_portions <= 0 then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  for r in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      r.quantity,
      r.unit,
      r.price,
      r.unit,
      coalesce(r.waste_percent, 0)
    );
    if v_line is null then
      -- Unpriced / invalid ingredient → skip entire recipe (do not write zeros).
      recipe_id := p_recipe_id;
      workspace_id := v_workspace;
      portion_cost := null;
      selling_price_net := v_selling;
      food_cost_pct := null;
      target_food_cost_pct := v_target;
      old_food_cost_pct := v_old_pct;
      skipped := true;
      return next;
      return;
    end if;
    v_batch := v_batch + v_line;
  end loop;

  if not v_has_items then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  v_portion := v_batch / v_portions;

  if v_selling is not null and v_selling > 0 then
    v_pct := (v_portion / v_selling) * 100;
  else
    v_pct := null;
  end if;

  insert into public.recipe_cost_snapshot as s (
    recipe_id,
    workspace_id,
    portion_cost,
    selling_price_net,
    food_cost_pct,
    target_food_cost_pct,
    computed_at
  )
  values (
    p_recipe_id,
    v_workspace,
    v_portion,
    v_selling,
    v_pct,
    coalesce(v_target, 30),
    now()
  )
  on conflict (recipe_id) do update
  set
    workspace_id = excluded.workspace_id,
    portion_cost = excluded.portion_cost,
    selling_price_net = excluded.selling_price_net,
    food_cost_pct = excluded.food_cost_pct,
    target_food_cost_pct = excluded.target_food_cost_pct,
    computed_at = excluded.computed_at;

  recipe_id := p_recipe_id;
  workspace_id := v_workspace;
  portion_cost := v_portion;
  selling_price_net := v_selling;
  food_cost_pct := v_pct;
  target_food_cost_pct := coalesce(v_target, 30);
  old_food_cost_pct := v_old_pct;
  skipped := false;
  return next;
end;
$$;

revoke all on function public.refresh_recipe_cost_snapshot(uuid) from public;
grant execute on function public.refresh_recipe_cost_snapshot(uuid) to authenticated;

-- Create alert only on threshold crossing (see docs/food-cost-alerts.md).
create or replace function public.check_food_cost_alert(p_recipe_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_snap record;
  v_name text;
  v_diff numeric;
begin
  if p_recipe_id is null then
    return;
  end if;

  select * into v_snap
  from public.refresh_recipe_cost_snapshot(p_recipe_id)
  limit 1;

  if v_snap is null or v_snap.skipped or v_snap.food_cost_pct is null then
    return;
  end if;

  if v_snap.selling_price_net is null or v_snap.selling_price_net <= 0 then
    return;
  end if;

  if not public.workspace_has_feature(v_snap.workspace_id, 'foodCostAlarm') then
    return;
  end if;

  if v_snap.food_cost_pct <= v_snap.target_food_cost_pct then
    return;
  end if;

  -- Crossing rule: previous must be null or at/under target.
  if v_snap.old_food_cost_pct is not null
     and v_snap.old_food_cost_pct > v_snap.target_food_cost_pct then
    return;
  end if;

  -- Already has an active unread alert.
  if exists (
    select 1
    from public.alerts a
    where a.kind = 'food_cost_over_target'
      and a.subject_id = p_recipe_id
      and a.read_at is null
  ) then
    return;
  end if;

  select name into v_name from public.recipes where id = p_recipe_id;
  v_diff := v_snap.food_cost_pct - v_snap.target_food_cost_pct;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_snap.workspace_id,
    'food_cost_over_target',
    p_recipe_id,
    jsonb_build_object(
      'recipe_name', coalesce(v_name, ''),
      'portion_cost', v_snap.portion_cost,
      'selling_price_net', v_snap.selling_price_net,
      'food_cost_pct', v_snap.food_cost_pct,
      'target_food_cost_pct', v_snap.target_food_cost_pct,
      'diff_pct', v_diff
    )
  )
  on conflict do nothing;
end;
$$;

revoke all on function public.check_food_cost_alert(uuid) from public;
grant execute on function public.check_food_cost_alert(uuid) to authenticated;

-- Mark alert read (cook+). Idempotent.
create or replace function public.mark_alert_read(p_alert_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_updated int;
begin
  if p_alert_id is null then
    raise exception 'INVALID_ALERT_ID' using errcode = '22023';
  end if;

  select workspace_id into v_workspace
  from public.alerts
  where id = p_alert_id;

  if v_workspace is null then
    return false;
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.alerts
  set read_at = now()
  where id = p_alert_id
    and read_at is null;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.mark_alert_read(uuid) from public;
grant execute on function public.mark_alert_read(uuid) to authenticated;

-- Guard: authenticated must not change alert rows except via mark_alert_read.
-- No UPDATE/INSERT/DELETE grants on alerts for authenticated.

-- ---------------------------------------------------------------------------
-- restock_ingredient: after price history, refresh affected recipes + alerts
-- ---------------------------------------------------------------------------
create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_workspace uuid;
  v_recipe_id uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id into v_workspace
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
  values (p_ingredient_id, p_new_price, v_row.workspace_id);

  -- Refresh every recipe that uses this ingredient (same transaction).
  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;

  return v_row;
end;
$$;

revoke all on function public.restock_ingredient(uuid, numeric, text) from public;
grant execute on function public.restock_ingredient(uuid, numeric, text) to authenticated;

-- Feature gate + entitlements: foodCostAlarm on Starter+
create or replace function public.workspace_has_feature(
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'advanced', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'advanced', 'team', 'business');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
    when 'schedule' then v_plan <> 'free'
    when 'priceHistory' then v_pro_plus
    when 'foodCostVariance' then v_pro_plus
    when 'foodCostAlarm' then v_starter_plus
    when 'food_cost_alarm' then v_starter_plus
    when 'basicReports' then v_pro_plus
    when 'prepListPdf' then v_plan <> 'free'
    when 'stockWriteOff' then v_plan <> 'free'
    when 'stockRestock' then v_plan <> 'free'
    when 'stockInventory' then v_pro_plus
    when 'teamMembers' then v_plan <> 'free'
    else false
  end;
end;
$$;

revoke all on function public.workspace_has_feature(uuid, text) from public;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated;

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
  starter_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'advanced', 'team', 'business');
  member_limit := case effective
    when 'advanced' then 10
    when 'business' then 10
    when 'team' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
-- END MIGRATION: 20261207120100_food_cost_alerts_functions.sql

-- BEGIN MIGRATION: 20261208120000_purchase_orders_schema.sql
-- =============================================================================
-- P8 F4: low stock alerts, suppliers, stock_movements, purchase orders
-- =============================================================================

-- ---------------------------------------------------------------------------
-- suppliers
-- ---------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null
    constraint suppliers_name_length check (length(trim(name)) between 1 and 120),
  contact_email text
    constraint suppliers_contact_email_format check (
      contact_email is null
      or contact_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    ),
  contact_phone text
    constraint suppliers_contact_phone_length check (
      contact_phone is null or length(trim(contact_phone)) between 1 and 40
    ),
  created_at timestamptz not null default now(),
  constraint suppliers_workspace_name_unique unique (workspace_id, name)
);

create index if not exists suppliers_workspace_id_idx
  on public.suppliers (workspace_id);

alter table public.suppliers enable row level security;
alter table public.suppliers force row level security;

revoke all on table public.suppliers from public, anon, authenticated;
grant select on table public.suppliers to authenticated;
grant insert, update, delete on table public.suppliers to authenticated;

drop policy if exists suppliers_select_cook on public.suppliers;
create policy suppliers_select_cook
  on public.suppliers
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

drop policy if exists suppliers_insert_chef on public.suppliers;
create policy suppliers_insert_chef
  on public.suppliers
  for insert to authenticated
  with check (public.is_member(workspace_id, 'chef'));

drop policy if exists suppliers_update_chef on public.suppliers;
create policy suppliers_update_chef
  on public.suppliers
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));

drop policy if exists suppliers_delete_chef on public.suppliers;
create policy suppliers_delete_chef
  on public.suppliers
  for delete to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- ---------------------------------------------------------------------------
-- ingredients: par / stock / pack / supplier
-- ---------------------------------------------------------------------------
alter table public.ingredients
  add column if not exists par_level numeric(12, 3);

alter table public.ingredients
  add column if not exists current_stock numeric(12, 3);

alter table public.ingredients
  add column if not exists pack_size numeric(12, 3);

alter table public.ingredients
  add column if not exists supplier_id uuid;

-- Defaults + backfill from stock_levels before NOT NULL / checks harden.
update public.ingredients i
set current_stock = coalesce(
  (
    select sl.qty
    from public.stock_levels sl
    where sl.ingredient_id = i.id
    order by sl.updated_at desc nulls last
    limit 1
  ),
  0
)
where i.current_stock is null;

update public.ingredients i
set par_level = sl.min_qty
from public.stock_levels sl
where sl.ingredient_id = i.id
  and i.par_level is null
  and sl.min_qty is not null
  and sl.min_qty > 0;

alter table public.ingredients
  alter column current_stock set default 0;

update public.ingredients set current_stock = 0 where current_stock is null;

alter table public.ingredients
  alter column current_stock set not null;

alter table public.ingredients
  drop constraint if exists ingredients_par_level_check;
alter table public.ingredients
  add constraint ingredients_par_level_check
  check (par_level is null or par_level >= 0);

alter table public.ingredients
  drop constraint if exists ingredients_current_stock_check;
alter table public.ingredients
  add constraint ingredients_current_stock_check
  check (current_stock >= 0);

alter table public.ingredients
  drop constraint if exists ingredients_pack_size_check;
alter table public.ingredients
  add constraint ingredients_pack_size_check
  check (pack_size is null or pack_size > 0);

alter table public.ingredients
  drop constraint if exists ingredients_supplier_id_fkey;
alter table public.ingredients
  add constraint ingredients_supplier_id_fkey
  foreign key (supplier_id) references public.suppliers (id) on delete set null;

create index if not exists ingredients_workspace_supplier_id_idx
  on public.ingredients (workspace_id, supplier_id);

-- Column-level update: authenticated may not touch current_stock directly.
revoke update on table public.ingredients from authenticated;
grant update (
  venue_id,
  workspace_id,
  name,
  unit,
  price,
  waste_percent,
  notes,
  version,
  par_level,
  pack_size,
  supplier_id,
  updated_at
) on table public.ingredients to authenticated;

-- Ensure select/insert/delete remain (re-assert after revoke patterns).
grant select, insert, delete on table public.ingredients to authenticated;

-- ---------------------------------------------------------------------------
-- stock_movements (append-only history; writes via RPC only)
-- ---------------------------------------------------------------------------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  delta numeric(12, 3) not null
    constraint stock_movements_delta_nonzero check (delta <> 0),
  reason text not null
    constraint stock_movements_reason_check check (
      reason in ('prijem', 'potrosnja', 'popis', 'greska_popisa', 'otpad', 'korekcija')
    ),
  note text,
  purchase_order_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists stock_movements_ingredient_created_at_idx
  on public.stock_movements (ingredient_id, created_at desc);

create index if not exists stock_movements_workspace_id_idx
  on public.stock_movements (workspace_id, created_at desc);

create index if not exists stock_movements_purchase_order_id_idx
  on public.stock_movements (purchase_order_id)
  where purchase_order_id is not null;

alter table public.stock_movements enable row level security;
alter table public.stock_movements force row level security;

revoke all on table public.stock_movements from public, anon, authenticated;
grant select on table public.stock_movements to authenticated;
-- no insert/update/delete for authenticated — RPC security definer only

drop policy if exists stock_movements_select_cook on public.stock_movements;
create policy stock_movements_select_cook
  on public.stock_movements
  for select to authenticated
  using (public.is_member(workspace_id, 'cook'));

-- ---------------------------------------------------------------------------
-- purchase_orders + items + counters
-- ---------------------------------------------------------------------------
create table if not exists public.order_counters (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  last_number integer not null default 0
    constraint order_counters_last_number_nonnegative check (last_number >= 0)
);

alter table public.order_counters enable row level security;
alter table public.order_counters force row level security;
revoke all on table public.order_counters from public, anon, authenticated;
-- service / security definer only

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  supplier_id uuid references public.suppliers (id) on delete set null,
  number integer not null
    constraint purchase_orders_number_positive check (number > 0),
  status text not null default 'nacrt'
    constraint purchase_orders_status_check check (
      status in ('nacrt', 'poslato', 'primljeno')
    ),
  sent_at timestamptz,
  sent_to text,
  received_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchase_orders_workspace_number_unique unique (workspace_id, number)
);

create index if not exists purchase_orders_workspace_status_idx
  on public.purchase_orders (workspace_id, status);

create index if not exists purchase_orders_workspace_created_at_idx
  on public.purchase_orders (workspace_id, created_at desc);

alter table public.purchase_orders enable row level security;
alter table public.purchase_orders force row level security;

revoke all on table public.purchase_orders from public, anon, authenticated;
grant select, insert, update on table public.purchase_orders to authenticated;
-- no delete for authenticated (keep audit trail); service_role may still delete via bypass

drop policy if exists purchase_orders_select_chef on public.purchase_orders;
create policy purchase_orders_select_chef
  on public.purchase_orders
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists purchase_orders_insert_chef on public.purchase_orders;
create policy purchase_orders_insert_chef
  on public.purchase_orders
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'chef')
    and status = 'nacrt'
  );

-- Draft field edits only while nacrt; status transitions go through RPC helpers
-- that use security definer. Authenticated update limited to draft metadata.
drop policy if exists purchase_orders_update_chef_draft on public.purchase_orders;
create policy purchase_orders_update_chef_draft
  on public.purchase_orders
  for update to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and status = 'nacrt'
  )
  with check (
    public.is_member(workspace_id, 'chef')
    and status = 'nacrt'
  );

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  ingredient_id uuid references public.ingredients (id) on delete set null,
  ingredient_name_snapshot text not null
    constraint purchase_order_items_name_length check (
      length(trim(ingredient_name_snapshot)) between 1 and 200
    ),
  unit text not null
    constraint purchase_order_items_unit_length check (length(trim(unit)) between 1 and 20),
  qty_ordered numeric(12, 3) not null
    constraint purchase_order_items_qty_ordered_positive check (qty_ordered > 0),
  qty_received numeric(12, 3)
    constraint purchase_order_items_qty_received_check check (
      qty_received is null or qty_received >= 0
    ),
  unit_price_received numeric(12, 2)
    constraint purchase_order_items_unit_price_received_check check (
      unit_price_received is null or unit_price_received >= 0
    )
);

create index if not exists purchase_order_items_order_id_idx
  on public.purchase_order_items (purchase_order_id);

alter table public.purchase_order_items enable row level security;
alter table public.purchase_order_items force row level security;

revoke all on table public.purchase_order_items from public, anon, authenticated;
grant select, insert, update, delete on table public.purchase_order_items to authenticated;

drop policy if exists purchase_order_items_select_chef on public.purchase_order_items;
create policy purchase_order_items_select_chef
  on public.purchase_order_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.purchase_orders po
      where po.id = purchase_order_id
        and public.is_member(po.workspace_id, 'chef')
    )
  );

drop policy if exists purchase_order_items_insert_chef_draft on public.purchase_order_items;
create policy purchase_order_items_insert_chef_draft
  on public.purchase_order_items
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.purchase_orders po
      where po.id = purchase_order_id
        and po.status = 'nacrt'
        and public.is_member(po.workspace_id, 'chef')
    )
  );

drop policy if exists purchase_order_items_update_chef_draft on public.purchase_order_items;
create policy purchase_order_items_update_chef_draft
  on public.purchase_order_items
  for update to authenticated
  using (
    exists (
      select 1
      from public.purchase_orders po
      where po.id = purchase_order_id
        and po.status = 'nacrt'
        and public.is_member(po.workspace_id, 'chef')
    )
  )
  with check (
    exists (
      select 1
      from public.purchase_orders po
      where po.id = purchase_order_id
        and po.status = 'nacrt'
        and public.is_member(po.workspace_id, 'chef')
    )
  );

drop policy if exists purchase_order_items_delete_chef_draft on public.purchase_order_items;
create policy purchase_order_items_delete_chef_draft
  on public.purchase_order_items
  for delete to authenticated
  using (
    exists (
      select 1
      from public.purchase_orders po
      where po.id = purchase_order_id
        and po.status = 'nacrt'
        and public.is_member(po.workspace_id, 'chef')
    )
  );

-- FK from stock_movements.purchase_order_id (added after purchase_orders exists)
alter table public.stock_movements
  drop constraint if exists stock_movements_purchase_order_id_fkey;
alter table public.stock_movements
  add constraint stock_movements_purchase_order_id_fkey
  foreign key (purchase_order_id) references public.purchase_orders (id) on delete set null;

-- ---------------------------------------------------------------------------
-- alerts: extend kind check with low_stock
-- ---------------------------------------------------------------------------
alter table public.alerts drop constraint if exists alerts_kind_check;
alter table public.alerts
  add constraint alerts_kind_check
  check (kind in ('food_cost_over_target', 'low_stock'));
-- END MIGRATION: 20261208120000_purchase_orders_schema.sql

-- BEGIN MIGRATION: 20261208120100_purchase_orders_functions.sql
-- =============================================================================
-- P8 F4: adjust_stock, low_stock alerts, PO number, mark sent, receive
-- =============================================================================

-- Feature flags: stockAlerts (Starter+), purchaseOrders (Pro+)
create or replace function public.workspace_has_feature(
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'advanced', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'advanced', 'team', 'business');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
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
    else false
  end;
end;
$$;

revoke all on function public.workspace_has_feature(uuid, text) from public;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated;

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
  starter_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'advanced', 'team', 'business');
  member_limit := case effective
    when 'advanced' then 10
    when 'business' then 10
    when 'team' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- check_low_stock_alert
-- ---------------------------------------------------------------------------
create or replace function public.check_low_stock_alert(p_ingredient_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_prev numeric;
begin
  if p_ingredient_id is null then
    return;
  end if;

  select
    i.id,
    i.workspace_id,
    i.name,
    i.unit,
    i.par_level,
    i.current_stock
  into v_row
  from public.ingredients i
  where i.id = p_ingredient_id;

  if v_row.id is null or v_row.par_level is null then
    return;
  end if;

  -- Resolved: stock back at/above par → mark unread low_stock alerts read.
  if v_row.current_stock >= v_row.par_level then
    update public.alerts
    set read_at = now()
    where kind = 'low_stock'
      and subject_id = p_ingredient_id
      and read_at is null;
    return;
  end if;

  if not public.workspace_has_feature(v_row.workspace_id, 'stockAlerts') then
    return;
  end if;

  -- Crossing detection uses session GUC set by adjust_stock before update.
  begin
    v_prev := nullif(current_setting('treuplate.stock_prev', true), '')::numeric;
  exception
    when others then
      v_prev := null;
  end;

  -- If previous was already under par, do not open a new alert.
  if v_prev is not null and v_prev < v_row.par_level then
    return;
  end if;

  if exists (
    select 1
    from public.alerts a
    where a.kind = 'low_stock'
      and a.subject_id = p_ingredient_id
      and a.read_at is null
  ) then
    return;
  end if;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_row.workspace_id,
    'low_stock',
    p_ingredient_id,
    jsonb_build_object(
      'ingredient_name', coalesce(v_row.name, ''),
      'current_stock', v_row.current_stock,
      'par_level', v_row.par_level,
      'unit', coalesce(v_row.unit, '')
    )
  )
  on conflict do nothing;
end;
$$;

revoke all on function public.check_low_stock_alert(uuid) from public;
grant execute on function public.check_low_stock_alert(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- apply_ingredient_price_internal (restock_ingredient core without auth re-check)
-- Used inside receive_purchase_order after chef auth already verified.
-- ---------------------------------------------------------------------------
create or replace function public.apply_ingredient_price_internal(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_recipe_id uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id into v_workspace
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id;

  insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
  values (p_ingredient_id, p_new_price, v_workspace);

  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;
end;
$$;

revoke all on function public.apply_ingredient_price_internal(uuid, numeric, text) from public;
-- not granted to authenticated — internal only

-- ---------------------------------------------------------------------------
-- adjust_stock
-- SECURITY DEFINER so stock_movements insert works without direct grants.
-- Auth: chef+ membership. Task asked invoker; definer required for movement log.
-- ---------------------------------------------------------------------------
create or replace function public.adjust_stock(
  p_ingredient_id uuid,
  p_delta numeric,
  p_reason text,
  p_note text default null,
  p_purchase_order_id uuid default null,
  p_allow_negative boolean default false
)
returns public.ingredients
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_prev numeric;
  v_next numeric;
  v_workspace uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'INVALID_DELTA' using errcode = '22023';
  end if;
  if p_delta in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or abs(p_delta) >= 10000000000
     or round(p_delta, 4) <> p_delta then
    raise exception 'INVALID_DELTA_PRECISION' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in (
    'prijem', 'potrosnja', 'popis', 'greska_popisa', 'otpad', 'korekcija'
  ) then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  select * into v_row
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_workspace := v_row.workspace_id;
  if v_workspace is null or not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  v_prev := coalesce(v_row.current_stock, 0);
  v_next := v_prev + p_delta;

  -- Default: never store negative stock. greska_popisa + allow_negative is an open
  -- owner decision and remains blocked by ingredients_current_stock_check.
  if v_next < 0 then
    raise exception 'NEGATIVE_STOCK' using errcode = 'P0001';
  end if;

  -- Expose previous stock to check_low_stock_alert (crossing rule).
  perform set_config('treuplate.stock_prev', v_prev::text, true);

  update public.ingredients
  set current_stock = v_next
  where id = p_ingredient_id
  returning * into v_row;

  insert into public.stock_movements (
    workspace_id,
    ingredient_id,
    delta,
    reason,
    note,
    purchase_order_id,
    created_by
  ) values (
    v_workspace,
    p_ingredient_id,
    p_delta,
    p_reason,
    nullif(trim(coalesce(p_note, '')), ''),
    p_purchase_order_id,
    auth.uid()
  );

  -- Mirror legacy stock_levels.qty when a row exists (trebovanje UI).
  update public.stock_levels sl
  set qty = v_row.current_stock,
      updated_at = now()
  where sl.ingredient_id = p_ingredient_id;

  perform public.check_low_stock_alert(p_ingredient_id);

  return v_row;
end;
$$;

revoke all on function public.adjust_stock(uuid, numeric, text, text, uuid, boolean) from public;
grant execute on function public.adjust_stock(uuid, numeric, text, text, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- allocate_purchase_order_number
-- ---------------------------------------------------------------------------
create or replace function public.allocate_purchase_order_number(p_workspace_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  if p_workspace_id is null then
    raise exception 'WORKSPACE_REQUIRED' using errcode = '22023';
  end if;
  if not public.is_member(p_workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  insert into public.order_counters (workspace_id, last_number)
  values (p_workspace_id, 0)
  on conflict (workspace_id) do nothing;

  update public.order_counters
  set last_number = last_number + 1
  where workspace_id = p_workspace_id
  returning last_number into v_next;

  if v_next is null then
    raise exception 'COUNTER_FAILED' using errcode = 'P0001';
  end if;

  return v_next;
end;
$$;

revoke all on function public.allocate_purchase_order_number(uuid) from public;
grant execute on function public.allocate_purchase_order_number(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- mark_purchase_order_sent (atomic nacrt → poslato)
-- ---------------------------------------------------------------------------
create or replace function public.mark_purchase_order_sent(
  p_order_id uuid,
  p_sent_to text default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.purchase_orders
  set
    status = 'poslato',
    sent_at = now(),
    sent_to = nullif(trim(coalesce(p_sent_to, '')), '')
  where id = p_order_id
    and status = 'nacrt'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_DRAFT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

revoke all on function public.mark_purchase_order_sent(uuid, text) from public;
grant execute on function public.mark_purchase_order_sent(uuid, text) to authenticated;

-- Compensate failed email send
create or replace function public.revert_purchase_order_sent(p_order_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.purchase_orders
  set
    status = 'nacrt',
    sent_at = null,
    sent_to = null
  where id = p_order_id
    and status = 'poslato'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

revoke all on function public.revert_purchase_order_sent(uuid) from public;
grant execute on function public.revert_purchase_order_sent(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- receive_purchase_order
-- ---------------------------------------------------------------------------
create or replace function public.receive_purchase_order(
  p_order_id uuid,
  p_lines jsonb
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.purchase_orders;
  v_line jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_price numeric;
  v_item record;
  v_all_received boolean;
  v_count int;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  select * into v_order
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_order.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if v_order.status = 'primljeno' then
    raise exception 'ORDER_ALREADY_RECEIVED' using errcode = 'P0001';
  end if;

  if v_order.status not in ('poslato', 'nacrt') then
    raise exception 'ORDER_NOT_RECEIVABLE' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    begin
      v_item_id := (v_line ->> 'item_id')::uuid;
    exception
      when others then
        raise exception 'INVALID_ITEM_ID' using errcode = '22023';
    end;

    begin
      v_qty := (v_line ->> 'qty_received')::numeric;
    exception
      when others then
        raise exception 'INVALID_QTY' using errcode = '22023';
    end;

    if v_qty is null or v_qty < 0 or round(v_qty, 4) <> v_qty then
      raise exception 'INVALID_QTY' using errcode = '22023';
    end if;

    if v_line ? 'unit_price' and nullif(v_line ->> 'unit_price', '') is not null then
      begin
        v_price := (v_line ->> 'unit_price')::numeric;
      exception
        when others then
          raise exception 'INVALID_PRICE' using errcode = '22023';
      end;
      if v_price is null or v_price < 0 or round(v_price, 2) <> v_price then
        raise exception 'INVALID_PRICE' using errcode = '22023';
      end if;
    else
      v_price := null;
    end if;

    select poi.*
    into v_item
    from public.purchase_order_items poi
    where poi.id = v_item_id
      and poi.purchase_order_id = p_order_id
    for update;

    if not found then
      raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
    end if;

    -- Idempotent line: if already fully recorded with same qty, skip stock again.
    if v_item.qty_received is not null and v_item.qty_received = v_qty then
      if v_price is not null and v_item.unit_price_received is distinct from v_price then
        update public.purchase_order_items
        set unit_price_received = v_price
        where id = v_item_id;
        if v_item.ingredient_id is not null and v_price > 0 then
          perform public.apply_ingredient_price_internal(
            v_item.ingredient_id,
            v_price,
            'prijem narudžbenice'
          );
        end if;
      end if;
      continue;
    end if;

    -- Prevent double-adding stock on partial re-entry: only apply delta of new receipt.
    if v_item.qty_received is not null then
      raise exception 'ITEM_ALREADY_RECEIVED' using errcode = 'P0001';
    end if;

    update public.purchase_order_items
    set
      qty_received = v_qty,
      unit_price_received = v_price
    where id = v_item_id;

    if v_qty > 0 then
      if v_item.ingredient_id is null then
        raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
      end if;

      perform public.adjust_stock(
        v_item.ingredient_id,
        v_qty,
        'prijem',
        'prijem narudžbenice',
        p_order_id,
        false
      );

      if v_price is not null and v_price > 0 then
        perform public.apply_ingredient_price_internal(
          v_item.ingredient_id,
          v_price,
          'prijem narudžbenice'
        );
      end if;
    end if;
  end loop;

  select bool_and(qty_received is not null), count(*)::int
  into v_all_received, v_count
  from public.purchase_order_items
  where purchase_order_id = p_order_id;

  if v_count = 0 then
    raise exception 'ORDER_EMPTY' using errcode = 'P0001';
  end if;

  if v_all_received then
    update public.purchase_orders
    set
      status = 'primljeno',
      received_at = now()
    where id = p_order_id
    returning * into v_order;
  else
    -- Partial: ensure at least poslato
    update public.purchase_orders
    set status = case when status = 'nacrt' then 'poslato' else status end
    where id = p_order_id
    returning * into v_order;
  end if;

  return v_order;
end;
$$;

revoke all on function public.receive_purchase_order(uuid, jsonb) from public;
grant execute on function public.receive_purchase_order(uuid, jsonb) to authenticated;
-- END MIGRATION: 20261208120100_purchase_orders_functions.sql

-- BEGIN MIGRATION: 20261209120000_waste_schema.sql
-- =============================================================================
-- P8 F5: waste_entries schema, RLS, immutability triggers
-- =============================================================================

create table if not exists public.waste_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ingredient_id uuid references public.ingredients (id) on delete set null,
  recipe_id uuid references public.recipes (id) on delete set null,
  ingredient_name_snapshot text not null
    constraint waste_entries_name_snapshot_length check (
      length(trim(ingredient_name_snapshot)) between 1 and 200
    ),
  quantity numeric(12, 3) not null
    constraint waste_entries_quantity_nonzero check (quantity <> 0)
    constraint waste_entries_quantity_abs_max check (abs(quantity) <= 1000000),
  unit text not null
    constraint waste_entries_unit_check check (
      unit in ('g', 'kg', 'ml', 'l', 'kom', 'pak')
    ),
  reason text not null
    constraint waste_entries_reason_check check (
      reason in ('istek', 'pokvareno', 'ostatak', 'greška', 'ostalo')
    ),
  -- Frozen unit cost; never updated after insert.
  unit_cost_snapshot numeric(12, 4) not null
    constraint waste_entries_unit_cost_nonnegative check (unit_cost_snapshot >= 0),
  -- Unrounded row amount; round only in aggregates (decision 6).
  cost_rsd numeric(18, 6) generated always as (quantity * unit_cost_snapshot) stored,
  is_correction boolean not null default false,
  corrects_entry_id uuid references public.waste_entries (id),
  note text
    constraint waste_entries_note_length check (note is null or length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Offline idempotency key (device-generated UUID).
  client_id uuid,
  constraint waste_entries_subject_xor check (
    (ingredient_id is not null) <> (recipe_id is not null)
  ),
  constraint waste_entries_quantity_sign check (
    quantity > 0 or is_correction
  ),
  constraint waste_entries_correction_link check (
    (is_correction = false) or (corrects_entry_id is not null)
  )
);

create unique index if not exists waste_entries_client_id_uidx
  on public.waste_entries (client_id)
  where client_id is not null;

create unique index if not exists waste_entries_corrects_entry_uidx
  on public.waste_entries (corrects_entry_id)
  where is_correction and corrects_entry_id is not null;

create index if not exists waste_entries_workspace_created_idx
  on public.waste_entries (workspace_id, created_at desc);

create index if not exists waste_entries_workspace_reason_created_idx
  on public.waste_entries (workspace_id, reason, created_at desc);

create index if not exists waste_entries_ingredient_id_idx
  on public.waste_entries (ingredient_id)
  where ingredient_id is not null;

create index if not exists waste_entries_recipe_id_idx
  on public.waste_entries (recipe_id)
  where recipe_id is not null;

alter table public.waste_entries enable row level security;

revoke all on table public.waste_entries from anon, authenticated;
grant select, insert on table public.waste_entries to authenticated;
-- No update/delete grants — history is append-only.

drop policy if exists waste_entries_select_member on public.waste_entries;
create policy waste_entries_select_member
  on public.waste_entries
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'waste_log')
  );

drop policy if exists waste_entries_insert_member on public.waste_entries;
create policy waste_entries_insert_member
  on public.waste_entries
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'waste_log')
    and created_by = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- Immutability: block update/delete for everyone (incl. service_role default path)
-- ---------------------------------------------------------------------------
create or replace function public.waste_entries_reject_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'WASTE_IMMUTABLE'
    using errcode = 'P0001',
          hint = 'Waste entries cannot be updated or deleted; use a correction row.';
end;
$$;

drop trigger if exists waste_entries_no_update on public.waste_entries;
create trigger waste_entries_no_update
  before update on public.waste_entries
  for each row
  execute function public.waste_entries_reject_mutation();

drop trigger if exists waste_entries_no_delete on public.waste_entries;
create trigger waste_entries_no_delete
  before delete on public.waste_entries
  for each row
  execute function public.waste_entries_reject_mutation();

-- ---------------------------------------------------------------------------
-- Before insert: fill snapshots; reject online client price spoofing
-- ---------------------------------------------------------------------------
create or replace function public.waste_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_price numeric;
  v_unit text;
  v_portion numeric;
  v_db_cost numeric;
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;

  if new.created_at is null then
    new.created_at := now();
  end if;

  if new.ingredient_id is not null then
    select i.name, i.price, i.unit
      into v_name, v_price, v_unit
    from public.ingredients i
    where i.id = new.ingredient_id
      and i.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := v_unit;
    end if;

    v_db_cost := coalesce(v_price, 0);

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      -- Online path: client must not invent a different unit cost.
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
    -- Offline path (client_id set): keep cached snapshot from capture time.

  elsif new.recipe_id is not null then
    select r.name into v_name
    from public.recipes r
    where r.id = new.recipe_id
      and r.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := 'kom';
    end if;

    select s.portion_cost into v_portion
    from public.recipe_cost_snapshot s
    where s.recipe_id = new.recipe_id;

    if v_portion is null then
      -- Attempt refresh once (F3 helper).
      perform public.refresh_recipe_cost_snapshot(new.recipe_id);
      select s.portion_cost into v_portion
      from public.recipe_cost_snapshot s
      where s.recipe_id = new.recipe_id;
    end if;

    if v_portion is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;

    v_db_cost := v_portion;

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
  else
    raise exception 'SUBJECT_REQUIRED' using errcode = '22023';
  end if;

  if new.unit_cost_snapshot is null or new.unit_cost_snapshot < 0 then
    raise exception 'INVALID_UNIT_COST' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists waste_entries_before_insert on public.waste_entries;
create trigger waste_entries_before_insert
  before insert on public.waste_entries
  for each row
  execute function public.waste_entries_before_insert();
-- END MIGRATION: 20261209120000_waste_schema.sql

-- BEGIN MIGRATION: 20261209120100_waste_functions.sql
-- =============================================================================
-- P8 F5: feature flags, add_waste_entry, correction, waste_report
-- =============================================================================

create or replace function public.workspace_has_feature(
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'advanced', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'advanced', 'team', 'business');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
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
    else false
  end;
end;
$$;

revoke all on function public.workspace_has_feature(uuid, text) from public;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated;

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
  starter_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'advanced', 'team', 'business');
  member_limit := case effective
    when 'advanced' then 10
    when 'business' then 10
    when 'team' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- add_waste_entry
-- ---------------------------------------------------------------------------
create or replace function public.add_waste_entry(
  p_ingredient_id uuid default null,
  p_recipe_id uuid default null,
  p_quantity numeric default null,
  p_unit text default null,
  p_reason text default null,
  p_note text default null,
  p_adjust_stock boolean default false,
  p_client_id uuid default null,
  p_unit_cost_snapshot numeric default null
)
returns public.waste_entries
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_workspace uuid;
  v_row public.waste_entries;
  v_existing public.waste_entries;
  v_name text;
  v_unit text;
  v_cost numeric;
  v_portion numeric;
begin
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if (p_ingredient_id is not null) = (p_recipe_id is not null) then
    raise exception 'SUBJECT_XOR_REQUIRED' using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity <= 0 or abs(p_quantity) > 1000000
     or round(p_quantity, 3) <> p_quantity then
    raise exception 'INVALID_QUANTITY' using errcode = '22023';
  end if;

  if p_reason is null or p_reason not in ('istek', 'pokvareno', 'ostatak', 'greška', 'ostalo') then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  if p_unit is not null and p_unit not in ('g', 'kg', 'ml', 'l', 'kom', 'pak') then
    raise exception 'INVALID_UNIT' using errcode = '22023';
  end if;

  if p_client_id is not null then
    select * into v_existing
    from public.waste_entries
    where client_id = p_client_id;
    if found then
      return v_existing;
    end if;
  end if;

  if p_ingredient_id is not null then
    select i.workspace_id, i.name, i.unit, coalesce(i.price, 0)
      into v_workspace, v_name, v_unit, v_cost
    from public.ingredients i
    where i.id = p_ingredient_id;

    if v_workspace is null then
      raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
    end if;
  else
    select r.workspace_id, r.name
      into v_workspace, v_name
    from public.recipes r
    where r.id = p_recipe_id;

    if v_workspace is null then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    v_unit := 'kom';

    select s.portion_cost into v_portion
    from public.recipe_cost_snapshot s
    where s.recipe_id = p_recipe_id;

    if v_portion is null then
      perform public.refresh_recipe_cost_snapshot(p_recipe_id);
      select s.portion_cost into v_portion
      from public.recipe_cost_snapshot s
      where s.recipe_id = p_recipe_id;
    end if;

    if v_portion is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;
    v_cost := v_portion;
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Offline: prefer cached unit cost captured at discard time.
  if p_client_id is not null and p_unit_cost_snapshot is not null then
    if p_unit_cost_snapshot < 0
       or p_unit_cost_snapshot <> p_unit_cost_snapshot
       or abs(p_unit_cost_snapshot) >= 10000000000 then
      raise exception 'INVALID_UNIT_COST' using errcode = '22023';
    end if;
    v_cost := p_unit_cost_snapshot;
  end if;

  if p_unit is not null then
    v_unit := p_unit;
  end if;

  begin
    insert into public.waste_entries (
      workspace_id,
      ingredient_id,
      recipe_id,
      ingredient_name_snapshot,
      quantity,
      unit,
      reason,
      unit_cost_snapshot,
      is_correction,
      note,
      created_by,
      client_id
    ) values (
      v_workspace,
      p_ingredient_id,
      p_recipe_id,
      v_name,
      p_quantity,
      v_unit,
      p_reason,
      v_cost,
      false,
      nullif(trim(coalesce(p_note, '')), ''),
      auth.uid(),
      p_client_id
    )
    returning * into v_row;
  exception
    when unique_violation then
      if p_client_id is not null then
        select * into v_existing
        from public.waste_entries
        where client_id = p_client_id;
        if found then
          return v_existing;
        end if;
      end if;
      raise;
  end;

  if coalesce(p_adjust_stock, false) then
    if p_ingredient_id is null then
      raise exception 'ADJUST_STOCK_INGREDIENT_ONLY' using errcode = '22023';
    end if;
    -- F4 present: adjust_stock with reason otpad (negative delta).
    perform public.adjust_stock(
      p_ingredient_id,
      -p_quantity,
      'otpad',
      nullif(trim(coalesce(p_note, '')), ''),
      null,
      false
    );
  end if;

  return v_row;
end;
$$;

revoke all on function public.add_waste_entry(
  uuid, uuid, numeric, text, text, text, boolean, uuid, numeric
) from public;
grant execute on function public.add_waste_entry(
  uuid, uuid, numeric, text, text, text, boolean, uuid, numeric
) to authenticated;

-- ---------------------------------------------------------------------------
-- add_waste_correction
-- ---------------------------------------------------------------------------
create or replace function public.add_waste_correction(
  p_entry_id uuid,
  p_note text default null
)
returns public.waste_entries
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_orig public.waste_entries;
  v_row public.waste_entries;
begin
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_entry_id is null then
    raise exception 'ENTRY_REQUIRED' using errcode = '22023';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  select * into v_orig
  from public.waste_entries
  where id = p_entry_id
  for update;

  if not found then
    raise exception 'ENTRY_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_orig.is_correction then
    raise exception 'CANNOT_CORRECT_CORRECTION' using errcode = 'P0001';
  end if;

  if not public.is_member(v_orig.workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_orig.workspace_id, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if v_orig.created_at < (now() - interval '24 hours') then
    raise exception 'CORRECTION_WINDOW_EXPIRED' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.waste_entries w
    where w.corrects_entry_id = p_entry_id and w.is_correction
  ) then
    raise exception 'CORRECTION_ALREADY_EXISTS' using errcode = 'P0001';
  end if;

  insert into public.waste_entries (
    workspace_id,
    ingredient_id,
    recipe_id,
    ingredient_name_snapshot,
    quantity,
    unit,
    reason,
    unit_cost_snapshot,
    is_correction,
    corrects_entry_id,
    note,
    created_by
  ) values (
    v_orig.workspace_id,
    v_orig.ingredient_id,
    v_orig.recipe_id,
    v_orig.ingredient_name_snapshot,
    -v_orig.quantity,
    v_orig.unit,
    'greška',
    v_orig.unit_cost_snapshot,
    true,
    v_orig.id,
    nullif(trim(coalesce(p_note, '')), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.add_waste_correction(uuid, text) from public;
grant execute on function public.add_waste_correction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- waste_report — single source of truth for widget + export
-- Period bounds are calendar dates in Europe/Belgrade.
-- ---------------------------------------------------------------------------
create or replace function public.waste_report(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns table (
  entry_id uuid,
  created_at timestamptz,
  local_date date,
  subject_name text,
  ingredient_id uuid,
  recipe_id uuid,
  quantity numeric,
  unit text,
  reason text,
  unit_cost_snapshot numeric,
  cost_rsd numeric,
  is_correction boolean,
  note text,
  total_net numeric,
  total_gross numeric,
  total_corrections numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_net numeric;
  v_gross numeric;
  v_corr numeric;
begin
  if p_workspace_id is null or p_from is null or p_to is null then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;

  if p_from > p_to then
    raise exception 'INVALID_PERIOD_ORDER' using errcode = '22023';
  end if;

  if (p_to - p_from) > 370 then
    raise exception 'PERIOD_TOO_LONG' using errcode = '22023';
  end if;

  if not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(p_workspace_id, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Inclusive Belgrade calendar day → UTC timestamptz range.
  v_from_ts := (p_from::timestamp at time zone 'Europe/Belgrade');
  v_to_ts := ((p_to + 1)::timestamp at time zone 'Europe/Belgrade');

  select
    round(coalesce(sum(w.cost_rsd), 0), 2),
    round(coalesce(sum(w.cost_rsd) filter (where not w.is_correction), 0), 2),
    round(coalesce(sum(w.cost_rsd) filter (where w.is_correction), 0), 2)
  into v_net, v_gross, v_corr
  from public.waste_entries w
  where w.workspace_id = p_workspace_id
    and w.created_at >= v_from_ts
    and w.created_at < v_to_ts;

  return query
  select
    w.id,
    w.created_at,
    (w.created_at at time zone 'Europe/Belgrade')::date,
    w.ingredient_name_snapshot,
    w.ingredient_id,
    w.recipe_id,
    w.quantity,
    w.unit,
    w.reason,
    w.unit_cost_snapshot,
    w.cost_rsd,
    w.is_correction,
    w.note,
    v_net,
    v_gross,
    v_corr
  from public.waste_entries w
  where w.workspace_id = p_workspace_id
    and w.created_at >= v_from_ts
    and w.created_at < v_to_ts
  order by w.created_at asc, w.id asc;
end;
$$;

revoke all on function public.waste_report(uuid, date, date) from public;
grant execute on function public.waste_report(uuid, date, date) to authenticated;

-- Summary helper for widget (reasons + top ingredients) — same rounding.
create or replace function public.waste_report_summary(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_net numeric;
  v_gross numeric;
  v_corr numeric;
  v_reasons jsonb;
  v_top jsonb;
begin
  if p_workspace_id is null or p_from is null or p_to is null then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;
  if p_from > p_to then
    raise exception 'INVALID_PERIOD_ORDER' using errcode = '22023';
  end if;
  if (p_to - p_from) > 370 then
    raise exception 'PERIOD_TOO_LONG' using errcode = '22023';
  end if;
  if not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not public.workspace_has_feature(p_workspace_id, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  v_from_ts := (p_from::timestamp at time zone 'Europe/Belgrade');
  v_to_ts := ((p_to + 1)::timestamp at time zone 'Europe/Belgrade');

  select
    round(coalesce(sum(w.cost_rsd), 0), 2),
    round(coalesce(sum(w.cost_rsd) filter (where not w.is_correction), 0), 2),
    round(coalesce(sum(w.cost_rsd) filter (where w.is_correction), 0), 2)
  into v_net, v_gross, v_corr
  from public.waste_entries w
  where w.workspace_id = p_workspace_id
    and w.created_at >= v_from_ts
    and w.created_at < v_to_ts;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.amount desc), '[]'::jsonb)
  into v_reasons
  from (
    select
      w.reason,
      round(coalesce(sum(w.cost_rsd), 0), 2) as amount
    from public.waste_entries w
    where w.workspace_id = p_workspace_id
      and w.created_at >= v_from_ts
      and w.created_at < v_to_ts
    group by w.reason
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.amount desc), '[]'::jsonb)
  into v_top
  from (
    select
      w.ingredient_name_snapshot as name,
      w.ingredient_id,
      round(coalesce(sum(w.cost_rsd), 0), 2) as amount
    from public.waste_entries w
    where w.workspace_id = p_workspace_id
      and w.created_at >= v_from_ts
      and w.created_at < v_to_ts
      and w.ingredient_id is not null
    group by w.ingredient_name_snapshot, w.ingredient_id
    order by round(coalesce(sum(w.cost_rsd), 0), 2) desc
    limit 5
  ) t;

  return jsonb_build_object(
    'total_net', v_net,
    'total_gross', v_gross,
    'total_corrections', v_corr,
    'reasons', v_reasons,
    'top_ingredients', v_top
  );
end;
$$;

revoke all on function public.waste_report_summary(uuid, date, date) from public;
grant execute on function public.waste_report_summary(uuid, date, date) to authenticated;
-- END MIGRATION: 20261209120100_waste_functions.sql

-- BEGIN MIGRATION: 20261212120000_billing.sql
-- Retire the former provider from the public schema while preserving financial history.
create schema billing_archive;
revoke all on schema billing_archive from public, anon, authenticated, service_role;

create table billing_archive.legacy_subscriptions as
select id, to_jsonb(s) as snapshot
from public.subscriptions s where paddle_subscription_id is null or paddle_price_id is null;
create table billing_archive.legacy_customers as
select id as user_id, stripe_customer_id as customer_id
from public.profiles where stripe_customer_id is not null;

drop function public.begin_stripe_event(text, text, jsonb);
drop function public.finish_stripe_event(text, text, uuid, uuid, text, jsonb);
alter table public.stripe_events set schema billing_archive;
alter table billing_archive.stripe_events rename to legacy_events;
alter table public.stripe_webhook_events set schema billing_archive;
alter table billing_archive.stripe_webhook_events rename to legacy_webhook_events;

delete from public.subscriptions where paddle_subscription_id is null or paddle_price_id is null;
alter table public.subscriptions drop constraint subscriptions_provider_identity;
alter table public.subscriptions
  drop column stripe_customer_id, drop column stripe_subscription_id, drop column stripe_price_id,
  alter column paddle_customer_id set not null, alter column paddle_subscription_id set not null,
  add column canceled_at timestamptz;
alter table public.subscriptions rename column paddle_price_id to price_id;
alter table public.subscriptions alter column price_id set not null;
alter table public.subscriptions drop constraint subscriptions_status_check;
alter table public.subscriptions add constraint subscriptions_status_check
  check (status in ('trialing', 'active', 'past_due', 'paused', 'canceled'));
alter table public.profiles drop column stripe_customer_id;

alter table public.paddle_events rename to billing_events;
alter table public.billing_events rename column processed_at to received_at;
alter table public.billing_events add column event_type text not null default 'subscription.legacy';
alter table public.billing_events alter column event_type drop default;
alter table public.billing_events enable row level security;
revoke all on public.billing_events from public, anon, authenticated;
grant select, insert on public.billing_events to service_role;

-- All server and workspace gates consume the same authoritative entitlement.
create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select effective.plan, s, timing.in_grace and effective.plan <> 'free'
  from public.subscriptions s
  cross join lateral (
    select coalesce(s.status = 'past_due' and now() < s.current_period_end + interval '72 hours', false) as in_grace,
           coalesce(s.status = 'canceled' and now() < s.current_period_end, false) as paid_canceled
  ) timing
  cross join lateral (
    select case
      when s.status in ('active', 'trialing') and s.paid_access_until > now()
        then coalesce(s.paid_access_plan, s.plan_key)
      when s.status in ('active', 'trialing') or timing.in_grace or timing.paid_canceled then s.plan_key
      else 'free'
    end as plan
  ) effective
  where s.user_id = p_user_id
  order by case effective.plan when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;

-- A single transaction owns the event marker, authorization and snapshot write.
-- A failed snapshot rolls back its marker, so a delivery retry can apply it.
drop function public.apply_paddle_subscription(text, timestamptz, text, jsonb);
create function public.apply_paddle_subscription(
  p_event_id text, p_occurred_at timestamptz, p_transaction_id text, p_subscription jsonb,
  p_event_type text default 'subscription.legacy'
) returns text language plpgsql security definer set search_path = '' as $$
declare
  snapshot public.subscriptions;
  owner_id uuid;
  entitlement record;
begin
  if exists (select from public.billing_events where id = p_event_id) then return 'duplicate'; end if;

  snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);
  snapshot.price_id := coalesce(snapshot.price_id, p_subscription ->> 'paddle_price_id');
  select id into owner_id from public.profiles where paddle_customer_id = snapshot.paddle_customer_id;
  if not found then return 'unknown_customer'; end if;
  if snapshot.user_id is not null and snapshot.user_id <> owner_id then return 'unauthorized_checkout'; end if;
  perform from auth.users where id = owner_id for key share;
  if not found then return 'unknown_customer'; end if;
  perform from public.profiles where id = owner_id
    and paddle_customer_id = snapshot.paddle_customer_id for update;
  if not found then return 'unknown_customer'; end if;

  if not exists (
    select from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
      and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id
  ) then
    if p_transaction_id is null then return 'awaiting_checkout'; end if;
    update public.paddle_checkout_authorizations set subscription_id = snapshot.paddle_subscription_id
      where transaction_id = p_transaction_id and customer_id = snapshot.paddle_customer_id
        and user_id = owner_id and price_id = snapshot.price_id
        and (subscription_id is null or subscription_id = snapshot.paddle_subscription_id);
    if not found then return 'unauthorized_checkout'; end if;
  end if;

  if snapshot.price_id is null then
    select price_id, plan_key into snapshot.price_id, snapshot.plan_key
      from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
        and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id;
  end if;

  insert into public.billing_events(id, event_type) values (p_event_id, p_event_type)
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  insert into public.subscriptions as existing (
    user_id, paddle_customer_id, paddle_subscription_id, price_id, paddle_event_at,
    plan_key, status, current_period_start, current_period_end, trial_end, canceled_at,
    cancel_at_period_end, paid_access_plan, paid_access_until
  ) values (
    owner_id, snapshot.paddle_customer_id, snapshot.paddle_subscription_id, snapshot.price_id,
    p_occurred_at, snapshot.plan_key, snapshot.status, snapshot.current_period_start,
    snapshot.current_period_end, snapshot.trial_end,
    case when snapshot.status = 'canceled' then coalesce(snapshot.canceled_at, p_occurred_at) end,
    snapshot.cancel_at_period_end, snapshot.paid_access_plan, snapshot.paid_access_until
  )
  on conflict (paddle_subscription_id) do update set
    paddle_event_at = excluded.paddle_event_at,
    price_id = excluded.price_id,
    plan_key = excluded.plan_key,
    status = excluded.status,
    current_period_start = excluded.current_period_start,
    current_period_end = case
      when excluded.status = 'canceled' and existing.status <> 'trialing'
        then greatest(excluded.current_period_end, existing.current_period_end)
      when excluded.status = 'past_due' and existing.status <> 'trialing'
        then coalesce(excluded.current_period_end, existing.current_period_end)
      else excluded.current_period_end end,
    trial_end = excluded.trial_end,
    canceled_at = excluded.canceled_at,
    cancel_at_period_end = excluded.cancel_at_period_end,
    paid_access_plan = excluded.paid_access_plan,
    paid_access_until = excluded.paid_access_until
  where (existing.paddle_event_at is null or existing.paddle_event_at < excluded.paddle_event_at)
    and existing.user_id = excluded.user_id and existing.paddle_customer_id = excluded.paddle_customer_id;

  if found then
    select * into entitlement from public.billing_entitlement_row(owner_id);
    update public.profiles set plan = coalesce(entitlement.plan, 'free'),
      plan_expires_at = case when entitlement.grace
        then (entitlement.subscription).current_period_end + interval '72 hours'
        when entitlement.plan <> 'free' then (entitlement.subscription).current_period_end end
    where id = owner_id;
  end if;
  return 'processed';
end
$$;

revoke all on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text) to service_role;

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
  starter_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'advanced', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'advanced', 'team', 'business');
  member_limit := case effective
    when 'advanced' then 10
    when 'business' then 10
    when 'team' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', (entitlement.subscription).paddle_customer_id,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', 1,
      'members', member_limit
    )
  );
end;
$$;

-- Allow account deletion to cascade through a workspace with no remaining members.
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
-- END MIGRATION: 20261212120000_billing.sql

-- BEGIN MIGRATION: 20261213120000_perf_indexes.sql
-- =============================================================================
-- perf_indexes: FK column indexes missing from earlier migrations.
-- Idempotent — all use CREATE INDEX IF NOT EXISTS.
-- =============================================================================

-- stock_movements.created_by (FK → auth.users)
create index if not exists stock_movements_created_by_idx
  on public.stock_movements (created_by)
  where created_by is not null;

-- waste_entries.created_by (FK → auth.users)
create index if not exists waste_entries_created_by_idx
  on public.waste_entries (created_by)
  where created_by is not null;

-- purchase_orders.created_by (FK → auth.users)
create index if not exists purchase_orders_created_by_idx
  on public.purchase_orders (created_by)
  where created_by is not null;

-- purchase_order_items.ingredient_id (FK → ingredients, used in joins/filters)
create index if not exists purchase_order_items_ingredient_id_idx
  on public.purchase_order_items (ingredient_id)
  where ingredient_id is not null;
-- END MIGRATION: 20261213120000_perf_indexes.sql

-- BEGIN MIGRATION: 20261213120100_rls_uid_cache.sql
-- =============================================================================
-- rls_uid_cache: Replace bare auth.uid() with (select auth.uid()) in all RLS
-- policies. The subquery form is evaluated once per statement instead of once
-- per row, cutting auth overhead on large scans.
-- Idempotent — drops before recreating.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

drop policy if exists "Users can select own profile" on public.profiles;
drop policy if exists "Users can update own full_name" on public.profiles;

create policy "Users can select own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update own full_name"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- venues
-- ---------------------------------------------------------------------------

drop policy if exists "Owners can select own venues" on public.venues;
drop policy if exists "Owners can insert own venues" on public.venues;
drop policy if exists "Owners can update own venues" on public.venues;
drop policy if exists "Owners can delete own venues" on public.venues;

create policy "Owners can select own venues"
  on public.venues for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Owners can insert own venues"
  on public.venues for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Owners can update own venues"
  on public.venues for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Owners can delete own venues"
  on public.venues for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- checklist_runs
-- ---------------------------------------------------------------------------

drop policy if exists "Owners can select own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can insert own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can update own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can delete own checklist runs" on public.checklist_runs;

create policy "Owners can select own checklist runs"
  on public.checklist_runs for select to authenticated
  using (
    (select auth.uid()) = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can insert own checklist runs"
  on public.checklist_runs for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can update own checklist runs"
  on public.checklist_runs for update to authenticated
  using (
    (select auth.uid()) = user_id
    and public.is_venue_owner(venue_id)
  )
  with check (
    (select auth.uid()) = user_id
    and public.is_venue_owner(venue_id)
  );

create policy "Owners can delete own checklist runs"
  on public.checklist_runs for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and public.is_venue_owner(venue_id)
  );

-- ---------------------------------------------------------------------------
-- legal_consents
-- ---------------------------------------------------------------------------

drop policy if exists "Users can select own legal consents" on public.legal_consents;
drop policy if exists "Users can insert own legal consents" on public.legal_consents;

create policy "Users can select own legal consents"
  on public.legal_consents for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own legal consents"
  on public.legal_consents for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- schedule_locations
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule location owners manage" on public.schedule_locations;
drop policy if exists "Schedule location members select" on public.schedule_locations;

create policy "Schedule location owners manage"
  on public.schedule_locations for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Schedule location members select"
  on public.schedule_locations for select to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      where e.location_id = id
        and e.user_id = (select auth.uid())
        and e.active
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_employees
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule employees owner all" on public.schedule_employees;
drop policy if exists "Schedule employees self select" on public.schedule_employees;

create policy "Schedule employees owner all"
  on public.schedule_employees for all to authenticated
  using (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  );

create policy "Schedule employees self select"
  on public.schedule_employees for select to authenticated
  using (user_id = (select auth.uid()) and active);

-- ---------------------------------------------------------------------------
-- schedule_assignments
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule assignments owner all" on public.schedule_assignments;
drop policy if exists "Schedule assignments member select" on public.schedule_assignments;

create policy "Schedule assignments owner all"
  on public.schedule_assignments for all to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  );

create policy "Schedule assignments member select"
  on public.schedule_assignments for select to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      where e.id = employee_id
        and e.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_publications
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule publications owner all" on public.schedule_publications;
drop policy if exists "Schedule publications member select" on public.schedule_publications;

create policy "Schedule publications owner all"
  on public.schedule_publications for all to authenticated
  using (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  );

create policy "Schedule publications member select"
  on public.schedule_publications for select to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      where e.location_id = location_id
        and e.user_id = (select auth.uid())
        and e.active
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_requests
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule requests owner all" on public.schedule_requests;
drop policy if exists "Schedule requests member select insert" on public.schedule_requests;

create policy "Schedule requests owner all"
  on public.schedule_requests for all to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  );

create policy "Schedule requests member select insert"
  on public.schedule_requests for select to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      where e.id = employee_id
        and e.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_notifications
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule notifications owner all" on public.schedule_notifications;
drop policy if exists "Schedule notifications member select delete" on public.schedule_notifications;

create policy "Schedule notifications owner all"
  on public.schedule_notifications for all to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_employees e
      join public.schedule_locations l on l.id = e.location_id
      where e.id = employee_id
        and l.owner_id = (select auth.uid())
    )
  );

create policy "Schedule notifications member select delete"
  on public.schedule_notifications for select to authenticated
  using (
    exists (
      select 1 from public.schedule_employees e
      where e.id = employee_id
        and e.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_share_links
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule share links owner all" on public.schedule_share_links;

create policy "Schedule share links owner all"
  on public.schedule_share_links for all to authenticated
  using (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- schedule_copy_undos
-- ---------------------------------------------------------------------------

drop policy if exists "Schedule copy undos owner all" on public.schedule_copy_undos;

create policy "Schedule copy undos owner all"
  on public.schedule_copy_undos for all to authenticated
  using (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.schedule_locations l
      where l.id = location_id
        and l.owner_id = (select auth.uid())
    )
  );
-- END MIGRATION: 20261213120100_rls_uid_cache.sql

-- BEGIN MIGRATION: 20261213120200_tenant_isolation.sql
-- Tenant isolation. Workspace data is shared by role within a workspace.
-- Personal profiles, subscriptions and consent history remain scoped to the user.
-- Billing, audit history and schedule mutations retain their restricted entry points.
-- Venues, recipes, ingredients, checklists, stock, suppliers, purchase orders,
-- waste and derived reporting rows are intentionally shared by workspace role.
-- Workspaces share their roster and active invitations with authorized managers.
-- Schedule owners share assigned locations with active employees. Public reads
-- remain limited to token-based schedule previews and opted-in recipe allergens.

create schema if not exists tenant_private;
revoke all on schema tenant_private from public, anon, authenticated;

alter table public.workspaces add column if not exists created_by uuid
  references auth.users (id) on delete set null;

-- Signup provisions a workspace through its trusted trigger. Authenticated
-- creation uses the same atomic workspace + owner membership pattern.
create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
begin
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

revoke all on function public.create_workspace(text) from public, anon, authenticated;
grant execute on function public.create_workspace(text) to authenticated;

-- Existing workspace membership is created only by acceptance of an invite.
drop policy if exists workspace_members_insert_manager on public.workspace_members;
revoke insert on public.workspace_members from public, anon, authenticated;
drop policy if exists workspaces_insert_authenticated on public.workspaces;
revoke insert, update on public.workspaces from public, anon, authenticated;
grant update (name) on public.workspaces to authenticated;

-- Managers need to see roster rows to manage them. Member identities and
-- workspace IDs are fixed. Only an owner may manage owner/manager roles.
drop policy if exists workspace_members_select_manager on public.workspace_members;
create policy workspace_members_select_manager on public.workspace_members
  for select to authenticated using (public.is_member(workspace_id, 'manager'));

drop policy if exists workspace_members_update_manager on public.workspace_members;
create policy workspace_members_update_manager on public.workspace_members
  for update to authenticated
  using (
    user_id <> (select auth.uid()) and (
      public.is_member(workspace_id, 'owner')
      or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
    )
  )
  with check (
    user_id <> (select auth.uid()) and (
      public.is_member(workspace_id, 'owner')
      or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
    )
  );

drop policy if exists workspace_members_delete_manager on public.workspace_members;
create policy workspace_members_delete_manager on public.workspace_members
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_member(workspace_id, 'owner')
    or (public.is_member(workspace_id, 'manager') and role in ('chef', 'cook'))
  );

revoke update on public.workspace_members from public, anon, authenticated;
grant update (role) on public.workspace_members to authenticated;

create or replace function public.workspace_members_guard_last_owner()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and current_setting('role') = 'authenticated'
     and old.role <> 'owner' and new.role = 'owner' then
    raise exception 'Access denied' using errcode = '42501';
  end if;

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

drop policy if exists "Owners can select own venues" on public.venues;
drop policy if exists "Owners can insert own venues" on public.venues;
drop policy if exists "Owners can update own venues" on public.venues;
drop policy if exists "Owners can delete own venues" on public.venues;
drop policy if exists "Owners can select own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can insert own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can update own checklist runs" on public.checklist_runs;
drop policy if exists "Owners can delete own checklist runs" on public.checklist_runs;

-- Keep venue ownership fixed for API clients. A venue manager may edit its name.
revoke update on public.venues from public, anon, authenticated;
grant update (name) on public.venues to authenticated;

create or replace function public.is_venue_owner(p_venue_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select from public.venues v
    where v.id = p_venue_id and v.owner_id = (select auth.uid())
      and public.is_member(v.workspace_id, 'cook')
  );
$$;

drop policy if exists checklist_runs_insert_cook on public.checklist_runs;
create policy checklist_runs_insert_cook on public.checklist_runs
  for insert to authenticated with check (
    public.is_member(workspace_id, 'cook') and user_id = (select auth.uid())
    and exists (
      select from public.checklist_templates t
      where t.id = checklist_runs.template_id
        and t.venue_id = checklist_runs.venue_id
    )
  );

drop policy if exists checklist_runs_update_cook on public.checklist_runs;
create policy checklist_runs_update_cook on public.checklist_runs
  for update to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and (user_id = (select auth.uid()) or public.is_member(workspace_id, 'chef'))
  )
  with check (
    public.is_member(workspace_id, 'cook')
    and (user_id = (select auth.uid()) or public.is_member(workspace_id, 'chef'))
    and exists (
      select from public.checklist_templates t
      where t.id = checklist_runs.template_id
        and t.venue_id = checklist_runs.venue_id
    )
  );

-- Each trigger receives pairs of foreign key column and parent table. For rows
-- without workspace_id, the first parent supplies the workspace for checks.
-- Workspace identifiers are fixed so later parent updates cannot split a tenant.
create or replace function public.assert_same_workspace()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb;
  v_workspace uuid := (v_new->>'workspace_id')::uuid;
  v_parent_workspace uuid;
  v_parent_id uuid;
  v_pos integer;
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    if v_new ? 'workspace_id' then
      if (v_old->>'workspace_id')::uuid is distinct from v_workspace then
        raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
      end if;
    else
      execute format('select workspace_id from public.%I where id = $1', tg_argv[1])
        into v_workspace using (v_old->>tg_argv[0])::uuid;
    end if;
  end if;

  for v_pos in 0..(tg_nargs - 1) by 2 loop
    v_parent_id := (v_new->>tg_argv[v_pos])::uuid;
    if v_parent_id is null then
      continue;
    end if;

    execute format('select workspace_id from public.%I where id = $1 for key share', tg_argv[v_pos + 1])
      into v_parent_workspace using v_parent_id;
    if v_parent_workspace is null or
       (v_workspace is not null and v_workspace <> v_parent_workspace) then
      raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
    end if;
    v_workspace := v_parent_workspace;
  end loop;

  if v_new ? 'workspace_id' then
    new.workspace_id := v_workspace;
  end if;
  return new;
end;
$$;

revoke all on function public.assert_same_workspace() from public, anon, authenticated;

do $$
declare
  v_spec record;
  v_column text;
  v_parent text;
  v_offset integer;
  v_scope text;
  v_mismatch boolean;
begin
  for v_spec in
    select * from (values
      ('venues', true, array[]::text[]),
      ('suppliers', true, array[]::text[]),
      ('ingredients', true, array['venue_id', 'venues', 'supplier_id', 'suppliers']),
      ('ingredient_price_history', true, array['ingredient_id', 'ingredients']),
      ('recipes', true, array['venue_id', 'venues']),
      ('recipe_items', true, array['recipe_id', 'recipes', 'ingredient_id', 'ingredients']),
      ('checklist_templates', true, array['venue_id', 'venues']),
      ('checklist_runs', true, array['venue_id', 'venues', 'template_id', 'checklist_templates']),
      ('shift_checklist_items', true, array['run_id', 'checklist_runs']),
      ('stock_levels', true, array['venue_id', 'venues', 'ingredient_id', 'ingredients']),
      ('stock_moves', true, array['venue_id', 'venues', 'ingredient_id', 'ingredients']),
      ('purchase_orders', true, array['supplier_id', 'suppliers']),
      ('purchase_order_items', false, array['purchase_order_id', 'purchase_orders', 'ingredient_id', 'ingredients']),
      ('stock_movements', true, array['ingredient_id', 'ingredients', 'purchase_order_id', 'purchase_orders']),
      ('recipe_cost_snapshot', true, array['recipe_id', 'recipes']),
      ('waste_entries', true, array['ingredient_id', 'ingredients', 'recipe_id', 'recipes', 'corrects_entry_id', 'waste_entries'])
    ) as rules(child, has_workspace, parents)
  loop
    execute format('lock table public.%I in share row exclusive mode', v_spec.child);

    -- A pre-existing mismatch needs review before declaring the data isolated.
    v_scope := case when v_spec.has_workspace then 'child.workspace_id' else format(
      '(select workspace_id from public.%I where id = child.%I)',
      v_spec.parents[2], v_spec.parents[1]) end;

    for v_offset in 1..cardinality(v_spec.parents) by 2 loop
      v_column := v_spec.parents[v_offset];
      v_parent := v_spec.parents[v_offset + 1];
      execute format(
        'select exists (select from public.%I child join public.%I parent on parent.id = child.%I
          where %s is distinct from parent.workspace_id)',
        v_spec.child, v_parent, v_column, v_scope
      ) into v_mismatch;
      if v_mismatch then
        raise exception 'Existing workspace mismatch in %.%', v_spec.child, v_column;
      end if;
    end loop;

    execute format('drop trigger if exists enforce_workspace_scope on public.%I', v_spec.child);
    execute format(
      'create trigger enforce_workspace_scope before insert or update on public.%I
        for each row execute function public.assert_same_workspace(%s)',
      v_spec.child, coalesce(
        (select string_agg(quote_literal(arg), ', ' order by pos)
         from unnest(v_spec.parents) with ordinality as args(arg, pos)), '')
    );
  end loop;
end;
$$;

-- An allergen row inherits its workspace solely from ingredient_id. The
-- ingredient_allergens policies check the associated ingredient on all writes.
-- A supplier has no parent in the kitchen domain and its workspace is fixed.

alter table billing_archive.legacy_customers enable row level security;
alter table billing_archive.legacy_subscriptions enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
  v_workspace_id uuid;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, coalesce(v_full_name, ''))
  on conflict (id) do update
    set full_name = excluded.full_name,
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name;

  select wm.workspace_id into v_workspace_id
  from public.workspace_members wm
  where wm.user_id = new.id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name, created_by)
    values ('Moja kuhinja', new.id)
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner')
    on conflict do nothing;
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  select new.id, coalesce(v_venue_name, 'Moj lokal'), v_workspace_id
  where not exists (
    select 1 from public.venues v where v.owner_id = new.id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Invite acceptance needs the seat count before the invitee becomes a member.
create or replace function tenant_private.workspace_member_seat_count(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (
    (select count(*)::integer from public.workspace_members where workspace_id = p_workspace_id)
    + (select count(*)::integer from public.workspace_invites
       where workspace_id = p_workspace_id
         and accepted_at is null
         and expires_at > now())
  );
$$;

revoke all on function tenant_private.workspace_member_seat_count(uuid) from public, anon, authenticated;

create or replace function tenant_private.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select case (select ent.plan from public.billing_entitlement_row(wm.user_id) ent)
    when 'advanced' then 10
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.role = 'owner'
  order by wm.created_at, wm.user_id
  limit 1;
$$;

revoke all on function tenant_private.workspace_member_limit(uuid) from public, anon, authenticated;

create or replace function public.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.is_member(p_workspace_id, 'cook')
    then coalesce(tenant_private.workspace_member_limit(p_workspace_id), 1)
    else 0 end;
$$;

revoke all on function public.workspace_member_limit(uuid) from public, anon, authenticated;
grant execute on function public.workspace_member_limit(uuid) to authenticated;

-- Invite creation and acceptance serialize on the same workspace row. Direct
-- changes to accepted_at/accepted_by are reserved for the acceptance function.
drop policy if exists workspace_invites_update_manager on public.workspace_invites;
revoke update on public.workspace_invites from public, anon, authenticated;

create or replace function public.enforce_workspace_invite_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if current_setting('role') = 'authenticated' then
    if not public.is_member(new.workspace_id, 'manager')
       or new.accepted_at is not null or new.accepted_by is not null then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    perform from public.workspaces w where w.id = new.workspace_id for update;
    if tenant_private.workspace_member_seat_count(new.workspace_id)
         >= coalesce(tenant_private.workspace_member_limit(new.workspace_id), 1) then
      raise exception 'MEMBER_LIMIT' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_workspace_invite_limit() from public, anon, authenticated;
drop trigger if exists workspace_invite_limit on public.workspace_invites;
create trigger workspace_invite_limit before insert on public.workspace_invites
  for each row execute function public.enforce_workspace_invite_limit();

create or replace function public.workspace_member_seat_count(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_member_seat_count(p_workspace_id)
    else 0 end;
$$;

revoke all on function public.workspace_member_seat_count(uuid) from public, anon, authenticated;
grant execute on function public.workspace_member_seat_count(uuid) to authenticated;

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

revoke all on function public.accept_workspace_invite(text) from public, anon, authenticated;
grant execute on function public.accept_workspace_invite(text) to authenticated;

-- Published allergens have their own opt-in gate and can check plan features internally.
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'advanced', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'advanced', 'team', 'business');

  return case p_feature
    when 'allergens' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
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
    else false
  end;
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;

create or replace function public.workspace_has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_has_feature(p_workspace_id, p_feature)
    else false end;
$$;

revoke all on function public.workspace_has_feature(uuid, text) from public, anon, authenticated;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated;

create or replace function public.published_recipe_allergens(p_recipe_id uuid)
returns table (
  allergen_code text,
  presence text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_published boolean;
  v_show boolean;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.published, r.show_allergens_public
  into v_workspace, v_published, v_show
  from public.recipes r
  where r.id = p_recipe_id;

  if v_workspace is null then
    return;
  end if;

  if not coalesce(v_published, false) then
    return;
  end if;

  if not coalesce(v_show, false) then
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_workspace, 'allergens') then
    return;
  end if;

  return query
  select
    ia.allergen_code,
    case
      when bool_or(ia.presence = 'contains') then 'contains'
      else 'trace'
    end as presence
  from public.recipe_items ri
  join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
  where ri.recipe_id = p_recipe_id
  group by ia.allergen_code
  order by ia.allergen_code;
end;
$$;

create or replace function public.refresh_recipe_cost_snapshot(p_recipe_id uuid)
returns table (
  recipe_id uuid,
  workspace_id uuid,
  portion_cost numeric,
  selling_price_net numeric,
  food_cost_pct numeric,
  target_food_cost_pct numeric,
  old_food_cost_pct numeric,
  skipped boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_portions numeric;
  v_selling numeric;
  v_target numeric;
  v_name text;
  v_old_pct numeric;
  v_batch numeric := 0;
  v_line numeric;
  v_has_items boolean := false;
  v_portion numeric;
  v_pct numeric;
  v_item record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.portions, r.selling_price_net, r.target_food_cost_pct, r.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes r
  where r.id = p_recipe_id and (
    current_setting('role') in ('none', 'service_role')
    or public.is_member(r.workspace_id, 'cook')
  );

  if v_workspace is null then
    if current_setting('role') not in ('none', 'service_role') then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    return;
  end if;

  select s.food_cost_pct into v_old_pct
  from public.recipe_cost_snapshot s
  where s.recipe_id = p_recipe_id;

  if v_portions is null or v_portions <= 0 then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  for v_item in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      v_item.quantity,
      v_item.unit,
      v_item.price,
      v_item.unit,
      coalesce(v_item.waste_percent, 0)
    );
    if v_line is null then
      -- Unpriced / invalid ingredient → skip entire recipe (do not write zeros).
      recipe_id := p_recipe_id;
      workspace_id := v_workspace;
      portion_cost := null;
      selling_price_net := v_selling;
      food_cost_pct := null;
      target_food_cost_pct := v_target;
      old_food_cost_pct := v_old_pct;
      skipped := true;
      return next;
      return;
    end if;
    v_batch := v_batch + v_line;
  end loop;

  if not v_has_items then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  v_portion := v_batch / v_portions;

  if v_selling is not null and v_selling > 0 then
    v_pct := (v_portion / v_selling) * 100;
  else
    v_pct := null;
  end if;

  insert into public.recipe_cost_snapshot as s (
    recipe_id,
    workspace_id,
    portion_cost,
    selling_price_net,
    food_cost_pct,
    target_food_cost_pct,
    computed_at
  )
  values (
    p_recipe_id,
    v_workspace,
    v_portion,
    v_selling,
    v_pct,
    coalesce(v_target, 30),
    now()
  )
  on conflict on constraint recipe_cost_snapshot_pkey do update
  set
    workspace_id = excluded.workspace_id,
    portion_cost = excluded.portion_cost,
    selling_price_net = excluded.selling_price_net,
    food_cost_pct = excluded.food_cost_pct,
    target_food_cost_pct = excluded.target_food_cost_pct,
    computed_at = excluded.computed_at;

  recipe_id := p_recipe_id;
  workspace_id := v_workspace;
  portion_cost := v_portion;
  selling_price_net := v_selling;
  food_cost_pct := v_pct;
  target_food_cost_pct := coalesce(v_target, 30);
  old_food_cost_pct := v_old_pct;
  skipped := false;
  return next;
end;
$$;

revoke all on function public.refresh_recipe_cost_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.refresh_recipe_cost_snapshot(uuid) to authenticated;

create or replace function public.check_food_cost_alert(p_recipe_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_snap record;
  v_name text;
  v_diff numeric;
begin
  if p_recipe_id is null then
    return;
  end if;

  if current_setting('role') not in ('none', 'service_role') and not exists (
    select from public.recipes r where r.id = p_recipe_id
      and public.is_member(r.workspace_id, 'chef')
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into v_snap
  from public.refresh_recipe_cost_snapshot(p_recipe_id)
  limit 1;

  if v_snap is null or v_snap.skipped or v_snap.food_cost_pct is null then
    return;
  end if;

  if v_snap.selling_price_net is null or v_snap.selling_price_net <= 0 then
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_snap.workspace_id, 'foodCostAlarm') then
    return;
  end if;

  if v_snap.food_cost_pct <= v_snap.target_food_cost_pct then
    return;
  end if;

  -- Crossing rule: previous must be null or at/under target.
  if v_snap.old_food_cost_pct is not null
     and v_snap.old_food_cost_pct > v_snap.target_food_cost_pct then
    return;
  end if;

  -- Already has an active unread alert.
  if exists (
    select 1
    from public.alerts a
    where a.kind = 'food_cost_over_target'
      and a.subject_id = p_recipe_id
      and a.read_at is null
  ) then
    return;
  end if;

  select name into v_name from public.recipes where id = p_recipe_id;
  v_diff := v_snap.food_cost_pct - v_snap.target_food_cost_pct;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_snap.workspace_id,
    'food_cost_over_target',
    p_recipe_id,
    jsonb_build_object(
      'recipe_name', coalesce(v_name, ''),
      'portion_cost', v_snap.portion_cost,
      'selling_price_net', v_snap.selling_price_net,
      'food_cost_pct', v_snap.food_cost_pct,
      'target_food_cost_pct', v_snap.target_food_cost_pct,
      'diff_pct', v_diff
    )
  )
  on conflict do nothing;
end;
$$;

revoke all on function public.check_food_cost_alert(uuid) from public, anon, authenticated;
grant execute on function public.check_food_cost_alert(uuid) to authenticated;

create or replace function public.check_low_stock_alert(p_ingredient_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_prev numeric;
begin
  if p_ingredient_id is null then
    return;
  end if;

  select
    i.id,
    i.workspace_id,
    i.name,
    i.unit,
    i.par_level,
    i.current_stock
  into v_row
  from public.ingredients i
  where i.id = p_ingredient_id;

  if v_row.id is null or v_row.par_level is null then
    return;
  end if;

  if current_setting('role') not in ('none', 'service_role')
     and not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  -- Resolved: stock back at/above par → mark unread low_stock alerts read.
  if v_row.current_stock >= v_row.par_level then
    update public.alerts
    set read_at = now()
    where kind = 'low_stock'
      and subject_id = p_ingredient_id
      and read_at is null;
    return;
  end if;

  if not tenant_private.workspace_has_feature(v_row.workspace_id, 'stockAlerts') then
    return;
  end if;

  -- Crossing detection uses session GUC set by adjust_stock before update.
  begin
    v_prev := nullif(current_setting('treuplate.stock_prev', true), '')::numeric;
  exception
    when others then
      v_prev := null;
  end;

  -- If previous was already under par, do not open a new alert.
  if v_prev is not null and v_prev < v_row.par_level then
    return;
  end if;

  if exists (
    select 1
    from public.alerts a
    where a.kind = 'low_stock'
      and a.subject_id = p_ingredient_id
      and a.read_at is null
  ) then
    return;
  end if;

  insert into public.alerts (workspace_id, kind, subject_id, payload)
  values (
    v_row.workspace_id,
    'low_stock',
    p_ingredient_id,
    jsonb_build_object(
      'ingredient_name', coalesce(v_row.name, ''),
      'current_stock', v_row.current_stock,
      'par_level', v_row.par_level,
      'unit', coalesce(v_row.unit, '')
    )
  )
  on conflict do nothing;
end;
$$;

revoke all on function public.check_low_stock_alert(uuid) from public, anon, authenticated;

create or replace function public.apply_ingredient_price_internal(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_recipe_id uuid;
  v_old_price numeric;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_new_price is null or p_new_price < 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;
  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id, price into v_workspace, v_old_price
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if current_setting('role') not in ('none', 'service_role')
     and not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id;

  if v_old_price is not distinct from p_new_price
     or not tenant_private.workspace_has_feature(v_workspace, 'stockRestock') then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (p_ingredient_id, p_new_price, v_workspace);
  end if;

  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;
end;
$$;

revoke all on function public.apply_ingredient_price_internal(uuid, numeric, text) from public, anon, authenticated;

create or replace function public.receive_purchase_order(
  p_order_id uuid,
  p_lines jsonb
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.purchase_orders;
  v_line jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_price numeric;
  v_item record;
  v_all_received boolean;
  v_count int;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  select po.* into v_order
  from public.purchase_orders po
  where po.id = p_order_id and public.is_member(po.workspace_id, 'chef')
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status = 'primljeno' then
    raise exception 'ORDER_ALREADY_RECEIVED' using errcode = 'P0001';
  end if;

  if v_order.status not in ('poslato', 'nacrt') then
    raise exception 'ORDER_NOT_RECEIVABLE' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    begin
      v_item_id := (v_line ->> 'item_id')::uuid;
    exception
      when others then
        raise exception 'INVALID_ITEM_ID' using errcode = '22023';
    end;

    begin
      v_qty := (v_line ->> 'qty_received')::numeric;
    exception
      when others then
        raise exception 'INVALID_QTY' using errcode = '22023';
    end;

    if v_qty is null or v_qty < 0 or round(v_qty, 4) <> v_qty then
      raise exception 'INVALID_QTY' using errcode = '22023';
    end if;

    if v_line ? 'unit_price' and nullif(v_line ->> 'unit_price', '') is not null then
      begin
        v_price := (v_line ->> 'unit_price')::numeric;
      exception
        when others then
          raise exception 'INVALID_PRICE' using errcode = '22023';
      end;
      if v_price is null or v_price < 0 or round(v_price, 2) <> v_price then
        raise exception 'INVALID_PRICE' using errcode = '22023';
      end if;
    else
      v_price := null;
    end if;

    select poi.*
    into v_item
    from public.purchase_order_items poi
    where poi.id = v_item_id
      and poi.purchase_order_id = p_order_id
    for update;

    if not found then
      raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_item.ingredient_id is not null and not exists (
      select from public.ingredients i
      where i.id = v_item.ingredient_id and i.workspace_id = v_order.workspace_id
    ) then
      raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
    end if;

    -- Idempotent line: if already fully recorded with same qty, skip stock again.
    if v_item.qty_received is not null and v_item.qty_received = v_qty then
      if v_price is not null and v_item.unit_price_received is distinct from v_price then
        update public.purchase_order_items
        set unit_price_received = v_price
        where id = v_item_id;
        if v_item.ingredient_id is not null and v_price > 0 then
          perform public.apply_ingredient_price_internal(
            v_item.ingredient_id,
            v_price,
            'prijem narudžbenice'
          );
        end if;
      end if;
      continue;
    end if;

    -- Prevent double-adding stock on partial re-entry: only apply delta of new receipt.
    if v_item.qty_received is not null then
      raise exception 'ITEM_ALREADY_RECEIVED' using errcode = 'P0001';
    end if;

    update public.purchase_order_items
    set
      qty_received = v_qty,
      unit_price_received = v_price
    where id = v_item_id;

    if v_qty > 0 then
      if v_item.ingredient_id is null then
        raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
      end if;

      perform public.adjust_stock(
        v_item.ingredient_id,
        v_qty,
        'prijem',
        'prijem narudžbenice',
        p_order_id,
        false
      );

      if v_price is not null and v_price > 0 then
        perform public.apply_ingredient_price_internal(
          v_item.ingredient_id,
          v_price,
          'prijem narudžbenice'
        );
      end if;
    end if;
  end loop;

  select bool_and(qty_received is not null), count(*)::int
  into v_all_received, v_count
  from public.purchase_order_items
  where purchase_order_id = p_order_id;

  if v_count = 0 then
    raise exception 'ORDER_EMPTY' using errcode = 'P0001';
  end if;

  if v_all_received then
    update public.purchase_orders
    set
      status = 'primljeno',
      received_at = now()
    where id = p_order_id
    returning * into v_order;
  else
    -- Partial: ensure at least poslato
    update public.purchase_orders
    set status = case when status = 'nacrt' then 'poslato' else status end
    where id = p_order_id
    returning * into v_order;
  end if;

  return v_order;
end;
$$;

revoke execute on function public.receive_purchase_order(uuid, jsonb) from public, anon;

-- Reassert narrower grants for public-schema routines with inherited API grants.
revoke execute on function public.is_venue_owner(uuid),
  public.is_member(uuid, text), public.list_workspace_members(uuid),
  public.lookup_workspace_invite(text), public.mark_alert_read(uuid),
  public.adjust_stock(uuid, numeric, text, text, uuid, boolean),
  public.allocate_purchase_order_number(uuid),
  public.mark_purchase_order_sent(uuid, text), public.revert_purchase_order_sent(uuid),
  public.set_ingredient_allergens(uuid, jsonb)
  from public, anon;

-- Schedule tables keep their direct grants revoked. This helper avoids
-- recursive RLS between employees and locations if policies are evaluated.
create or replace function public.schedule_location_access(p_location_id uuid, p_owner_only boolean)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select from public.schedule_locations l
    where l.id = p_location_id and l.owner_id = (select auth.uid())
  ) or (
    not p_owner_only and exists (
      select from public.schedule_employees e
      where e.location_id = p_location_id and e.user_id = (select auth.uid()) and e.active
    )
  );
$$;

revoke all on function public.schedule_location_access(uuid, boolean) from public, anon, authenticated;
grant execute on function public.schedule_location_access(uuid, boolean) to authenticated;

drop policy if exists "Schedule location members select" on public.schedule_locations;
create policy "Schedule location members select"
  on public.schedule_locations for select to authenticated
  using (public.schedule_location_access(schedule_locations.id, false));

drop policy if exists "Schedule employees owner all" on public.schedule_employees;
create policy "Schedule employees owner all"
  on public.schedule_employees for all to authenticated
  using (public.schedule_location_access(schedule_employees.location_id, true))
  with check (public.schedule_location_access(schedule_employees.location_id, true));

drop policy if exists "Schedule publications member select" on public.schedule_publications;
create policy "Schedule publications member select"
  on public.schedule_publications for select to authenticated
  using (public.schedule_location_access(schedule_publications.location_id, false));

-- Apply the same allowlist to old stored previews and to new ones.
create or replace function tenant_private.schedule_share_payload(p_preview jsonb)
returns jsonb
language sql immutable set search_path = public
as $$
  select case when p_preview is not null then jsonb_build_object(
    'venueName', p_preview->'venueName',
    'monday', p_preview->'monday',
    'employees', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', employee->'id',
        'full_name', employee->'full_name'
      ) order by pos), '[]'::jsonb)
      from jsonb_array_elements(p_preview->'employees') with ordinality as e(employee, pos)
    ),
    'assignments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'employee_id', assignment->'employee_id',
        'date', assignment->'date',
        'code', assignment->'code',
        'custom_start', assignment->'custom_start',
        'custom_end', assignment->'custom_end'
      ) order by pos), '[]'::jsonb)
      from jsonb_array_elements(p_preview->'assignments') with ordinality as a(assignment, pos)
    )
  ) end;
$$;

revoke all on function tenant_private.schedule_share_payload(jsonb) from public, anon, authenticated;

create or replace function public.schedule_preview(p_location uuid, p_week date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select tenant_private.schedule_share_payload(jsonb_build_object(
    'venueName', l.name,
    'monday', p_week,
    'employees', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', e.id,
            'full_name', case
              when cardinality(parts.names) > 1
                then parts.names[1] || ' ' || left(parts.names[cardinality(parts.names)], 1) || '.'
              else parts.names[1]
            end
          )
          order by e.created_at, e.id
        ),
        '[]'::jsonb
      )
      from public.schedule_staff(l.id) e
      cross join lateral (
        select regexp_split_to_array(trim(e.full_name), '\s+') as names
      ) parts
    ),
    -- schedule_shifts already strips location_id from each assignment row
    'assignments', public.schedule_shifts(
      l.id,
      p_week,
      p_week + 7,
      array(select e.id from public.schedule_staff(l.id) e)
    )
  ))
  from public.schedule_locations l
  where l.id = p_location;
$$;

revoke all on function public.schedule_preview(uuid, date) from public, anon, authenticated;

create or replace function public.schedule_public(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select tenant_private.schedule_share_payload(s.preview)
  from public.schedule_share_links s
  join public.schedule_locations l on l.id = s.location_id
  where s.token = p_token
    and s.revoked_at is null
    and public.schedule_rank(l.owner_id) >= case when l.is_default then 1 else 4 end;
$$;

-- Preserve the owner plan's history permissions for shared workspaces.
drop policy if exists ingredient_price_history_select_member on public.ingredient_price_history;
create policy ingredient_price_history_select_member on public.ingredient_price_history
  for select to authenticated using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'priceHistory')
  );

create or replace function public.log_ingredient_price_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.price is not null
     and tenant_private.workspace_has_feature(new.workspace_id, 'stockRestock')
     and (tg_op = 'INSERT' or new.price is distinct from old.price) then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (new.id, new.price, new.workspace_id);
  end if;
  return new;
end;
$$;

revoke all on function public.log_ingredient_price_change() from public, anon, authenticated;

create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_workspace uuid;
  v_recipe_id uuid;
  v_old_price numeric;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price <= 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id, price into v_workspace, v_old_price
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- A changed price in a paid workspace is already recorded by the trigger.
  if v_old_price is not distinct from p_new_price
     or not public.workspace_has_feature(v_workspace, 'stockRestock') then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (p_ingredient_id, p_new_price, v_row.workspace_id);
  end if;

  -- Refresh every recipe that uses this ingredient (same transaction).
  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;

  return v_row;
end;
$$;

revoke execute on function public.restock_ingredient(uuid, numeric, text) from public, anon;

-- These routines execute as triggers. Direct client roles need no EXECUTE.
revoke execute on function public.enforce_free_limit(), public.enforce_price_history_plan(),
  public.enforce_stock_item_limit(), public.set_schedule_location_workspace_from_owner(),
  public.set_venue_workspace_from_owner(), public.set_workspace_id_from_ingredient(),
  public.set_workspace_id_from_recipe(), public.set_workspace_id_from_run(),
  public.set_workspace_id_from_schedule_location(), public.set_workspace_id_from_venue(),
  public.waste_entries_before_insert(), public.waste_entries_reject_mutation(),
  public.workspace_members_guard_last_owner()
  from public, anon, authenticated;
-- END MIGRATION: 20261213120200_tenant_isolation.sql

-- BEGIN MIGRATION: 20261213120300_premium_feature_guards.sql
-- Enforce paid workspace features for direct API calls as well as Next.js.
-- Billing continues to use the canonical Paddle subscription and grace period.

alter table public.subscriptions enable row level security;
revoke all on table public.subscriptions from public, anon, authenticated;
grant select on table public.subscriptions to authenticated;
grant select, insert, update, delete on table public.subscriptions to service_role;

-- Advanced uses the Business schedule capabilities (multiple locations and
-- monthly export). Admission still uses the same authoritative subscription.
create or replace function public.schedule_rank(p_owner uuid)
returns integer language sql stable security definer set search_path = public
as $$
  select case (select plan from public.billing_entitlement_row(p_owner))
    when 'advanced' then 4 when 'pro' then 2 when 'starter' then 1 else 0 end;
$$;
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;

-- Scheduled Edge jobs have no user JWT. Only the service role may check an
-- arbitrary workspace. User requests still need active workspace membership.
create or replace function public.workspace_has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when current_setting('role') = 'service_role'
                   or public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_has_feature(p_workspace_id, p_feature)
    else false end;
$$;
revoke all on function public.workspace_has_feature(uuid, text) from public, anon, authenticated;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated, service_role;

create or replace function tenant_private.require_billing_feature(p_workspace_id uuid, p_feature text)
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if not tenant_private.workspace_has_feature(p_workspace_id, p_feature) then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function tenant_private.require_billing_feature(uuid, text) from public, anon, authenticated;

-- Starter can manage orders from stock alerts. Creating orders from a recipe
-- plan and PDF export still have a separate Pro feature gate in the app.
drop policy if exists purchase_orders_require_paid_access on public.purchase_orders;
create policy purchase_orders_require_paid_access on public.purchase_orders as restrictive
  for all to authenticated
  using (public.workspace_has_feature(workspace_id, 'stockAlerts'))
  with check (public.workspace_has_feature(workspace_id, 'stockAlerts'));

-- Item policies query their parent order and inherit its restrictive policy.
drop policy if exists suppliers_require_paid_access on public.suppliers;
create policy suppliers_require_paid_access on public.suppliers as restrictive
  for all to authenticated
  using (public.workspace_has_feature(workspace_id, 'stockAlerts'))
  with check (public.workspace_has_feature(workspace_id, 'stockAlerts'));

drop policy if exists stock_movements_require_paid_access on public.stock_movements;
create policy stock_movements_require_paid_access on public.stock_movements as restrictive
  for select to authenticated using (public.workspace_has_feature(workspace_id, 'stockAlerts'));

drop policy if exists alerts_require_paid_access on public.alerts;
create policy alerts_require_paid_access on public.alerts as restrictive
  for select to authenticated using (
    public.workspace_has_feature(workspace_id, case kind
      when 'low_stock' then 'stockAlerts'
      when 'food_cost_over_target' then 'foodCostAlarm'
    end)
  );

drop policy if exists recipe_cost_snapshot_require_paid_access on public.recipe_cost_snapshot;
create policy recipe_cost_snapshot_require_paid_access on public.recipe_cost_snapshot as restrictive
  for select to authenticated using (public.workspace_has_feature(workspace_id, 'foodCostAlarm'));

create or replace function public.allocate_purchase_order_number(p_workspace_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  if p_workspace_id is null then
    raise exception 'WORKSPACE_REQUIRED' using errcode = '22023';
  end if;
  if not public.is_member(p_workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(p_workspace_id, 'stockAlerts');

  insert into public.order_counters (workspace_id, last_number)
  values (p_workspace_id, 0)
  on conflict (workspace_id) do nothing;

  update public.order_counters
  set last_number = last_number + 1
  where workspace_id = p_workspace_id
  returning last_number into v_next;

  if v_next is null then
    raise exception 'COUNTER_FAILED' using errcode = 'P0001';
  end if;

  return v_next;
end;
$$;

create or replace function public.mark_purchase_order_sent(
  p_order_id uuid,
  p_sent_to text default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_row.workspace_id, 'stockAlerts');

  update public.purchase_orders
  set
    status = 'poslato',
    sent_at = now(),
    sent_to = nullif(trim(coalesce(p_sent_to, '')), '')
  where id = p_order_id
    and status = 'nacrt'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_DRAFT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

create or replace function public.revert_purchase_order_sent(p_order_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.purchase_orders;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;

  select * into v_row
  from public.purchase_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_row.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_row.workspace_id, 'stockAlerts');

  update public.purchase_orders
  set
    status = 'nacrt',
    sent_at = null,
    sent_to = null
  where id = p_order_id
    and status = 'poslato'
  returning * into v_row;

  if not found then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

create or replace function public.receive_purchase_order(
  p_order_id uuid,
  p_lines jsonb
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.purchase_orders;
  v_line jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_price numeric;
  v_item record;
  v_all_received boolean;
  v_count int;
begin
  if p_order_id is null then
    raise exception 'ORDER_REQUIRED' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  select po.* into v_order
  from public.purchase_orders po
  where po.id = p_order_id and public.is_member(po.workspace_id, 'chef')
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform tenant_private.require_billing_feature(v_order.workspace_id, 'stockAlerts');

  if v_order.status = 'primljeno' then
    raise exception 'ORDER_ALREADY_RECEIVED' using errcode = 'P0001';
  end if;

  if v_order.status not in ('poslato', 'nacrt') then
    raise exception 'ORDER_NOT_RECEIVABLE' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    begin
      v_item_id := (v_line ->> 'item_id')::uuid;
    exception
      when others then
        raise exception 'INVALID_ITEM_ID' using errcode = '22023';
    end;

    begin
      v_qty := (v_line ->> 'qty_received')::numeric;
    exception
      when others then
        raise exception 'INVALID_QTY' using errcode = '22023';
    end;

    if v_qty is null or v_qty < 0 or round(v_qty, 4) <> v_qty then
      raise exception 'INVALID_QTY' using errcode = '22023';
    end if;

    if v_line ? 'unit_price' and nullif(v_line ->> 'unit_price', '') is not null then
      begin
        v_price := (v_line ->> 'unit_price')::numeric;
      exception
        when others then
          raise exception 'INVALID_PRICE' using errcode = '22023';
      end;
      if v_price is null or v_price < 0 or round(v_price, 2) <> v_price then
        raise exception 'INVALID_PRICE' using errcode = '22023';
      end if;
    else
      v_price := null;
    end if;

    select poi.*
    into v_item
    from public.purchase_order_items poi
    where poi.id = v_item_id
      and poi.purchase_order_id = p_order_id
    for update;

    if not found then
      raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_item.ingredient_id is not null and not exists (
      select from public.ingredients i
      where i.id = v_item.ingredient_id and i.workspace_id = v_order.workspace_id
    ) then
      raise exception 'WORKSPACE_MISMATCH' using errcode = '42501';
    end if;

    -- Idempotent line: if already fully recorded with same qty, skip stock again.
    if v_item.qty_received is not null and v_item.qty_received = v_qty then
      if v_price is not null and v_item.unit_price_received is distinct from v_price then
        update public.purchase_order_items
        set unit_price_received = v_price
        where id = v_item_id;
        if v_item.ingredient_id is not null and v_price > 0 then
          perform public.apply_ingredient_price_internal(
            v_item.ingredient_id,
            v_price,
            'prijem narudžbenice'
          );
        end if;
      end if;
      continue;
    end if;

    -- Prevent double-adding stock on partial re-entry: only apply delta of new receipt.
    if v_item.qty_received is not null then
      raise exception 'ITEM_ALREADY_RECEIVED' using errcode = 'P0001';
    end if;

    update public.purchase_order_items
    set
      qty_received = v_qty,
      unit_price_received = v_price
    where id = v_item_id;

    if v_qty > 0 then
      if v_item.ingredient_id is null then
        raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
      end if;

      perform public.adjust_stock(
        v_item.ingredient_id,
        v_qty,
        'prijem',
        'prijem narudžbenice',
        p_order_id,
        false
      );

      if v_price is not null and v_price > 0 then
        perform public.apply_ingredient_price_internal(
          v_item.ingredient_id,
          v_price,
          'prijem narudžbenice'
        );
      end if;
    end if;
  end loop;

  select bool_and(qty_received is not null), count(*)::int
  into v_all_received, v_count
  from public.purchase_order_items
  where purchase_order_id = p_order_id;

  if v_count = 0 then
    raise exception 'ORDER_EMPTY' using errcode = 'P0001';
  end if;

  if v_all_received then
    update public.purchase_orders
    set
      status = 'primljeno',
      received_at = now()
    where id = p_order_id
    returning * into v_order;
  else
    -- Partial: ensure at least poslato
    update public.purchase_orders
    set status = case when status = 'nacrt' then 'poslato' else status end
    where id = p_order_id
    returning * into v_order;
  end if;

  return v_order;
end;
$$;

create or replace function public.adjust_stock(
  p_ingredient_id uuid,
  p_delta numeric,
  p_reason text,
  p_note text default null,
  p_purchase_order_id uuid default null,
  p_allow_negative boolean default false
)
returns public.ingredients
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_prev numeric;
  v_next numeric;
  v_workspace uuid;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'INVALID_DELTA' using errcode = '22023';
  end if;
  if p_delta in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or abs(p_delta) >= 10000000000
     or round(p_delta, 4) <> p_delta then
    raise exception 'INVALID_DELTA_PRECISION' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in (
    'prijem', 'potrosnja', 'popis', 'greska_popisa', 'otpad', 'korekcija'
  ) then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  select * into v_row
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_workspace := v_row.workspace_id;
  if v_workspace is null or not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_workspace, case
    when p_reason in ('popis', 'greska_popisa', 'korekcija') then 'stockInventory'
    else 'stockAlerts'
  end);

  v_prev := coalesce(v_row.current_stock, 0);
  v_next := v_prev + p_delta;

  -- Default: never store negative stock. greska_popisa + allow_negative is an open
  -- owner decision and remains blocked by ingredients_current_stock_check.
  if v_next < 0 then
    raise exception 'NEGATIVE_STOCK' using errcode = 'P0001';
  end if;

  -- Expose previous stock to check_low_stock_alert (crossing rule).
  perform set_config('treuplate.stock_prev', v_prev::text, true);

  update public.ingredients
  set current_stock = v_next
  where id = p_ingredient_id
  returning * into v_row;

  insert into public.stock_movements (
    workspace_id,
    ingredient_id,
    delta,
    reason,
    note,
    purchase_order_id,
    created_by
  ) values (
    v_workspace,
    p_ingredient_id,
    p_delta,
    p_reason,
    nullif(trim(coalesce(p_note, '')), ''),
    p_purchase_order_id,
    auth.uid()
  );

  -- Mirror legacy stock_levels.qty when a row exists (trebovanje UI).
  update public.stock_levels sl
  set qty = v_row.current_stock,
      updated_at = now()
  where sl.ingredient_id = p_ingredient_id;

  perform public.check_low_stock_alert(p_ingredient_id);

  return v_row;
end;
$$;

create or replace function public.mark_alert_read(p_alert_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_updated int;
  v_kind text;
begin
  if p_alert_id is null then
    raise exception 'INVALID_ALERT_ID' using errcode = '22023';
  end if;

  select workspace_id, kind into v_workspace, v_kind
  from public.alerts
  where id = p_alert_id;

  if v_workspace is null then
    return false;
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform tenant_private.require_billing_feature(v_workspace, case v_kind when 'low_stock' then 'stockAlerts' else 'foodCostAlarm' end);

  update public.alerts
  set read_at = now()
  where id = p_alert_id
    and read_at is null;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

create or replace function public.refresh_recipe_cost_snapshot(p_recipe_id uuid)
returns table (
  recipe_id uuid,
  workspace_id uuid,
  portion_cost numeric,
  selling_price_net numeric,
  food_cost_pct numeric,
  target_food_cost_pct numeric,
  old_food_cost_pct numeric,
  skipped boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_portions numeric;
  v_selling numeric;
  v_target numeric;
  v_name text;
  v_old_pct numeric;
  v_batch numeric := 0;
  v_line numeric;
  v_has_items boolean := false;
  v_portion numeric;
  v_pct numeric;
  v_item record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.portions, r.selling_price_net, r.target_food_cost_pct, r.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes r
  where r.id = p_recipe_id and (
    current_setting('role') in ('none', 'service_role')
    or public.is_member(r.workspace_id, 'cook')
  );

  if v_workspace is null then
    if current_setting('role') not in ('none', 'service_role') then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    return;
  end if;

  if current_setting('role') = 'authenticated' then
    perform tenant_private.require_billing_feature(v_workspace, 'foodCostAlarm');
  end if;

  select s.food_cost_pct into v_old_pct
  from public.recipe_cost_snapshot s
  where s.recipe_id = p_recipe_id;

  if v_portions is null or v_portions <= 0 then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  for v_item in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      v_item.quantity,
      v_item.unit,
      v_item.price,
      v_item.unit,
      coalesce(v_item.waste_percent, 0)
    );
    if v_line is null then
      -- Unpriced / invalid ingredient → skip entire recipe (do not write zeros).
      recipe_id := p_recipe_id;
      workspace_id := v_workspace;
      portion_cost := null;
      selling_price_net := v_selling;
      food_cost_pct := null;
      target_food_cost_pct := v_target;
      old_food_cost_pct := v_old_pct;
      skipped := true;
      return next;
      return;
    end if;
    v_batch := v_batch + v_line;
  end loop;

  if not v_has_items then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  v_portion := v_batch / v_portions;

  if v_selling is not null and v_selling > 0 then
    v_pct := (v_portion / v_selling) * 100;
  else
    v_pct := null;
  end if;

  insert into public.recipe_cost_snapshot as s (
    recipe_id,
    workspace_id,
    portion_cost,
    selling_price_net,
    food_cost_pct,
    target_food_cost_pct,
    computed_at
  )
  values (
    p_recipe_id,
    v_workspace,
    v_portion,
    v_selling,
    v_pct,
    coalesce(v_target, 30),
    now()
  )
  on conflict on constraint recipe_cost_snapshot_pkey do update
  set
    workspace_id = excluded.workspace_id,
    portion_cost = excluded.portion_cost,
    selling_price_net = excluded.selling_price_net,
    food_cost_pct = excluded.food_cost_pct,
    target_food_cost_pct = excluded.target_food_cost_pct,
    computed_at = excluded.computed_at;

  recipe_id := p_recipe_id;
  workspace_id := v_workspace;
  portion_cost := v_portion;
  selling_price_net := v_selling;
  food_cost_pct := v_pct;
  target_food_cost_pct := coalesce(v_target, 30);
  old_food_cost_pct := v_old_pct;
  skipped := false;
  return next;
end;
$$;

create or replace function public.restock_ingredient(
  p_ingredient_id uuid,
  p_new_price numeric,
  p_note text default null
)
returns public.ingredients
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.ingredients;
  v_workspace uuid;
  v_recipe_id uuid;
  v_old_price numeric;
begin
  if p_ingredient_id is null then
    raise exception 'INGREDIENT_REQUIRED' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price <= 0 then
    raise exception 'INVALID_PRICE' using errcode = '22023';
  end if;

  if p_new_price in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or p_new_price >= 10000000000
     or round(p_new_price, 2) <> p_new_price then
    raise exception 'INVALID_PRICE_PRECISION' using errcode = '22023';
  end if;

  if p_note is not null and char_length(trim(p_note)) > 500 then
    raise exception 'INVALID_RESTOCK_INPUT' using errcode = '22023';
  end if;

  select workspace_id, price into v_workspace, v_old_price
  from public.ingredients
  where id = p_ingredient_id
  for update;

  if v_workspace is null then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'stockRestock') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  update public.ingredients
  set
    price = p_new_price,
    notes = case
      when p_note is null or length(trim(p_note)) = 0 then notes
      else left(trim(p_note), 500)
    end
  where id = p_ingredient_id
  returning * into v_row;

  if not found then
    raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- A changed price in a paid workspace is already recorded by the trigger.
  if v_old_price is not distinct from p_new_price then
    insert into public.ingredient_price_history (ingredient_id, price, workspace_id)
    values (p_ingredient_id, p_new_price, v_row.workspace_id);
  end if;

  -- Refresh every recipe that uses this ingredient (same transaction).
  for v_recipe_id in
    select distinct ri.recipe_id
    from public.recipe_items ri
    where ri.ingredient_id = p_ingredient_id
  loop
    perform public.check_food_cost_alert(v_recipe_id);
  end loop;

  return v_row;
end;
$$;
-- END MIGRATION: 20261213120300_premium_feature_guards.sql

-- BEGIN MIGRATION: 20261220120000_plans_team_business.sql
-- Phase 1: canonical plans; legacy Advanced is accepted only as an input.
-- Preserve the latest tenant isolation, billing timing and invitation locking.

alter table public.subscriptions drop constraint if exists subscriptions_plan_key_check;
alter table public.subscriptions drop constraint if exists subscriptions_paid_access_plan_check;
alter table public.profiles drop constraint if exists profiles_plan_check;

update public.subscriptions set plan_key = 'business' where plan_key = 'advanced';
update public.subscriptions set paid_access_plan = 'business' where paid_access_plan = 'advanced';
update public.profiles set plan = 'business' where plan = 'advanced';

alter table public.subscriptions add constraint subscriptions_plan_key_check
  check (plan_key in ('free', 'starter', 'pro', 'team', 'business'));
alter table public.subscriptions add constraint subscriptions_paid_access_plan_check
  check (paid_access_plan is null or paid_access_plan in ('starter', 'pro', 'team', 'business'));
-- Keep the unrelated legacy Premium alias; Advanced is normalized before checks.
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'starter', 'pro', 'premium', 'team', 'business'));

create or replace function public.normalize_subscription_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan_key = 'advanced' then new.plan_key := 'business'; end if;
  if new.paid_access_plan = 'advanced' then new.paid_access_plan := 'business'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_subscription_plan_input() from public, anon, authenticated;
drop trigger if exists normalize_subscription_plan_input on public.subscriptions;
create trigger normalize_subscription_plan_input
  before insert or update of plan_key, paid_access_plan on public.subscriptions
  for each row execute function public.normalize_subscription_plan_input();

create or replace function public.normalize_profile_plan_input()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan = 'advanced' then new.plan := 'business'; end if;
  return new;
end;
$$;
revoke all on function public.normalize_profile_plan_input() from public, anon, authenticated;
drop trigger if exists normalize_profile_plan_input on public.profiles;
create trigger normalize_profile_plan_input
  before insert or update of plan on public.profiles
  for each row execute function public.normalize_profile_plan_input();

create or replace function public.plan_member_limit(p_plan text)
returns integer language sql immutable set search_path = '' as $$
  select case p_plan
    when 'advanced' then 25
    when 'business' then 25
    when 'team' then 15
    when 'pro' then 10
    when 'starter' then 3
    else 1
  end;
$$;
revoke all on function public.plan_member_limit(text) from public, anon, authenticated;
grant execute on function public.plan_member_limit(text) to authenticated, service_role;


create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql stable set search_path = public as $$
  select case effective.plan when 'advanced' then 'business' else effective.plan end,
    s, timing.in_grace and effective.plan <> 'free'
  from public.subscriptions s
  cross join lateral (
    select coalesce(s.status = 'past_due' and now() < s.current_period_end + interval '72 hours', false) as in_grace,
           coalesce(s.status = 'canceled' and now() < s.current_period_end, false) as paid_canceled
  ) timing
  cross join lateral (
    select case
      when s.status in ('active', 'trialing') and s.paid_access_until > now()
        then coalesce(s.paid_access_plan, s.plan_key)
      when s.status in ('active', 'trialing') or timing.in_grace or timing.paid_canceled then s.plan_key
      else 'free'
    end as plan
  ) effective
  where s.user_id = p_user_id
  order by case effective.plan when 'business' then 4 when 'advanced' then 4 when 'team' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end desc,
    (s.status in ('active', 'trialing')) desc,
    s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
  limit 1
$$;

create or replace function public.schedule_rank(p_owner uuid)
returns integer language sql stable security definer set search_path = public
as $$
  select case (select plan from public.billing_entitlement_row(p_owner))
    when 'business' then 4 when 'advanced' then 4 when 'team' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end;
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
  starter_plus boolean;
  member_limit integer;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'team', 'business');
  member_limit := public.plan_member_limit(effective);

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', (entitlement.subscription).paddle_customer_id,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free',
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', starter_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

create or replace function tenant_private.workspace_member_limit(p_workspace_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select public.plan_member_limit((select ent.plan from public.billing_entitlement_row(wm.user_id) ent))
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.role = 'owner'
  order by wm.created_at, wm.user_id
  limit 1;
$$;

-- Acceptance uses plan_member_limit through the shared private workspace limit.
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

  v_plan := coalesce((select plan from public.billing_entitlement_row(v_owner)), 'free');
  v_pro_plus := v_plan in ('pro', 'team', 'business');
  v_starter_plus := v_plan in ('starter', 'pro', 'team', 'business');

  return case p_feature
    when 'allergens' then v_starter_plus
    when 'pos_import' then v_pro_plus
    when 'accounting_norms' then v_pro_plus
    when 'manageSubscription' then v_plan <> 'free'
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
    else false
  end;
end;
$$;

create or replace function public.workspace_has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when current_setting('role') = 'service_role'
                   or public.is_member(p_workspace_id, 'cook')
    then tenant_private.workspace_has_feature(p_workspace_id, p_feature)
    else false end;
$$;

-- Direct stock writes retain the same checks, extended to both new paid tiers.
drop policy if exists stock_moves_check_billing on public.stock_moves;
create policy stock_moves_check_billing on public.stock_moves as restrictive
  for insert to authenticated with check (
    (type <> 'otpis' or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'team', 'business'))
    and (type <> 'korekcija' or (select public.effective_owner_plan(auth.uid())) in ('pro', 'team', 'business'))
    and (type <> 'dopuna' or unit_cost is null
      or (select public.effective_owner_plan(auth.uid())) in ('starter', 'pro', 'team', 'business'))
  );

-- Explicitly retain the latest RPC privileges.
revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;
revoke all on function public.schedule_rank(uuid) from public, anon, authenticated;
revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
revoke all on function tenant_private.workspace_member_limit(uuid) from public, anon, authenticated;
revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;
revoke all on function public.accept_workspace_invite(text) from public, anon, authenticated;
grant execute on function public.accept_workspace_invite(text) to authenticated;
revoke all on function public.workspace_has_feature(uuid, text) from public, anon, authenticated;
grant execute on function public.workspace_has_feature(uuid, text) to authenticated, service_role;
-- END MIGRATION: 20261220120000_plans_team_business.sql

-- BEGIN MIGRATION: 20261221120000_pos_import.sql
-- =============================================================================
-- Phase 11: POS import persistence (mappings, imports, recipe_sales, RPCs)
-- =============================================================================

-- Normalize POS article names the same way as the client matcher (approx).
create or replace function public.normalize_pos_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    trim(both ' ' from regexp_replace(
      lower(
        translate(
          coalesce(p_name, ''),
          'ÁÀÂÄÃÅáàâäãåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖÕóòôöõÚÙÛÜúùûüÝýÿČĆĐŠŽčćđšžÑñÐð',
          'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuYyyCCDSZccdszNnDd'
        )
      ),
      '[^a-z0-9]+',
      ' ',
      'g'
    )),
    ''
  );
$$;

revoke all on function public.normalize_pos_name(text) from public;
grant execute on function public.normalize_pos_name(text) to authenticated;

-- ---------------------------------------------------------------------------
-- pos_item_mappings
-- ---------------------------------------------------------------------------
create table if not exists public.pos_item_mappings (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  pos_name text not null
    constraint pos_item_mappings_pos_name_length check (
      length(trim(pos_name)) between 1 and 200
    ),
  pos_name_norm text not null
    constraint pos_item_mappings_pos_name_norm_length check (
      length(pos_name_norm) between 1 and 200
    ),
  action text not null
    constraint pos_item_mappings_action_check check (action in ('recipe', 'skip')),
  recipe_id uuid references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pos_item_mappings_venue_norm_unique unique (venue_id, pos_name_norm),
  constraint pos_item_mappings_action_recipe_check check (
    (action = 'recipe' and recipe_id is not null)
    or (action = 'skip' and recipe_id is null)
  )
);

create index if not exists pos_item_mappings_workspace_id_idx
  on public.pos_item_mappings (workspace_id);

create index if not exists pos_item_mappings_recipe_id_idx
  on public.pos_item_mappings (recipe_id)
  where recipe_id is not null;

drop trigger if exists pos_item_mappings_set_updated_at on public.pos_item_mappings;
create trigger pos_item_mappings_set_updated_at
  before update on public.pos_item_mappings
  for each row
  execute function public.set_updated_at();

drop trigger if exists pos_item_mappings_set_workspace on public.pos_item_mappings;
create trigger pos_item_mappings_set_workspace
  before insert on public.pos_item_mappings
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.pos_item_mappings enable row level security;
alter table public.pos_item_mappings force row level security;

revoke all on table public.pos_item_mappings from public, anon, authenticated;
grant select, insert, update, delete on table public.pos_item_mappings to authenticated;

drop policy if exists pos_item_mappings_select_member on public.pos_item_mappings;
create policy pos_item_mappings_select_member
  on public.pos_item_mappings
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_insert_member on public.pos_item_mappings;
create policy pos_item_mappings_insert_member
  on public.pos_item_mappings
  for insert to authenticated
  with check (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_update_member on public.pos_item_mappings;
create policy pos_item_mappings_update_member
  on public.pos_item_mappings
  for update to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  )
  with check (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

drop policy if exists pos_item_mappings_delete_member on public.pos_item_mappings;
create policy pos_item_mappings_delete_member
  on public.pos_item_mappings
  for delete to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

-- ---------------------------------------------------------------------------
-- pos_imports
-- ---------------------------------------------------------------------------
create table if not exists public.pos_imports (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  sale_id uuid not null,
  sale_date date not null,
  file_name text not null
    constraint pos_imports_file_name_length check (
      length(trim(file_name)) between 1 and 260
    ),
  file_sha256 text not null
    constraint pos_imports_file_sha256_format check (file_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'applied'
    constraint pos_imports_status_check check (status in ('applied', 'undone')),
  line_count integer not null default 0
    constraint pos_imports_line_count_nonnegative check (line_count >= 0),
  portion_count numeric(14, 4) not null default 0
    constraint pos_imports_portion_count_nonnegative check (portion_count >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  constraint pos_imports_sale_id_unique unique (sale_id)
);

create unique index if not exists pos_imports_applied_sha_uidx
  on public.pos_imports (venue_id, file_sha256)
  where status = 'applied';

create index if not exists pos_imports_workspace_created_idx
  on public.pos_imports (workspace_id, created_at desc);

create index if not exists pos_imports_venue_created_idx
  on public.pos_imports (venue_id, created_at desc);

drop trigger if exists pos_imports_set_workspace on public.pos_imports;
create trigger pos_imports_set_workspace
  before insert on public.pos_imports
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.pos_imports enable row level security;
alter table public.pos_imports force row level security;

revoke all on table public.pos_imports from public, anon, authenticated;
grant select on table public.pos_imports to authenticated;
-- Mutations go through security definer RPCs only.

drop policy if exists pos_imports_select_member on public.pos_imports;
create policy pos_imports_select_member
  on public.pos_imports
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and public.workspace_has_feature(workspace_id, 'pos_import')
  );

-- ---------------------------------------------------------------------------
-- recipe_sales
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_sales (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  recipe_id uuid not null references public.recipes (id) on delete restrict,
  sale_id uuid not null,
  import_id uuid references public.pos_imports (id) on delete set null,
  sale_date date not null,
  portions numeric(14, 4) not null
    constraint recipe_sales_portions_positive check (portions > 0),
  price numeric(14, 2) not null default 0
    constraint recipe_sales_price_nonnegative check (price >= 0),
  pos_name text
    constraint recipe_sales_pos_name_length check (
      pos_name is null or length(trim(pos_name)) between 1 and 200
    ),
  undone boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists recipe_sales_venue_sale_date_idx
  on public.recipe_sales (venue_id, sale_date);

create index if not exists recipe_sales_workspace_sale_date_idx
  on public.recipe_sales (workspace_id, sale_date);

create index if not exists recipe_sales_sale_id_idx
  on public.recipe_sales (sale_id);

create index if not exists recipe_sales_import_id_idx
  on public.recipe_sales (import_id)
  where import_id is not null;

drop trigger if exists recipe_sales_set_workspace on public.recipe_sales;
create trigger recipe_sales_set_workspace
  before insert on public.recipe_sales
  for each row
  execute function public.set_workspace_id_from_venue();

alter table public.recipe_sales enable row level security;
alter table public.recipe_sales force row level security;

revoke all on table public.recipe_sales from public, anon, authenticated;
grant select on table public.recipe_sales to authenticated;
-- Mutations go through security definer RPCs only.

drop policy if exists recipe_sales_select_member on public.recipe_sales;
create policy recipe_sales_select_member
  on public.recipe_sales
  for select to authenticated
  using (
    public.is_member(workspace_id, 'cook')
    and (
      public.workspace_has_feature(workspace_id, 'pos_import')
      or public.workspace_has_feature(workspace_id, 'accounting_norms')
    )
  );

-- ---------------------------------------------------------------------------
-- apply_pos_import
-- Client may send recipe_id + portions + pos_name. Ingredient qty is always
-- derived from recipe_items on the server.
-- ---------------------------------------------------------------------------
create or replace function public.apply_pos_import(
  p_venue_id uuid,
  p_sale_date date,
  p_file_name text,
  p_file_sha256 text,
  p_lines jsonb,
  p_remember jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_sale_id uuid := gen_random_uuid();
  v_import_id uuid := gen_random_uuid();
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_line jsonb;
  v_pos_name text;
  v_recipe_id uuid;
  v_portions numeric;
  v_norm text;
  v_recipe record;
  v_item record;
  v_level record;
  v_deduct numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_unit_cost numeric;
  v_line_count integer := 0;
  v_portion_total numeric := 0;
  v_remember jsonb;
  v_action text;
  v_existing_sha uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null then
    raise exception 'VENUE_REQUIRED' using errcode = '22023';
  end if;

  if p_sale_date is null then
    raise exception 'SALE_DATE_REQUIRED' using errcode = '22023';
  end if;

  if p_file_name is null or length(trim(p_file_name)) = 0 or length(trim(p_file_name)) > 260 then
    raise exception 'INVALID_FILE_NAME' using errcode = '22023';
  end if;

  if p_file_sha256 is null or p_file_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_FILE_SHA' using errcode = '22023';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 500 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  if p_remember is not null and jsonb_typeof(p_remember) <> 'array' then
    raise exception 'INVALID_REMEMBER' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Reject any prior import of the same file (applied or undone).
  select pi.id into v_existing_sha
  from public.pos_imports pi
  where pi.venue_id = p_venue_id
    and pi.file_sha256 = p_file_sha256
  limit 1;

  if v_existing_sha is not null then
    raise exception 'DUPLICATE_IMPORT' using errcode = 'P0001';
  end if;

  -- Aggregate portions by recipe on the server (never trust client ingredient qty).
  create temporary table if not exists tmp_pos_recipe_portions (
    recipe_id uuid primary key,
    portions numeric(14, 4) not null,
    price numeric(14, 2) not null default 0
  ) on commit drop;

  create temporary table if not exists tmp_pos_sale_lines (
    pos_name text not null,
    recipe_id uuid not null,
    portions numeric(14, 4) not null
  ) on commit drop;

  create temporary table if not exists tmp_pos_deductions (
    ingredient_id uuid primary key,
    qty numeric(14, 4) not null,
    unit_cost numeric(14, 4) not null default 0
  ) on commit drop;

  truncate tmp_pos_recipe_portions;
  truncate tmp_pos_sale_lines;
  truncate tmp_pos_deductions;

  for v_line in
    select value from jsonb_array_elements(p_lines)
  loop
    v_pos_name := nullif(trim(coalesce(v_line->>'pos_name', v_line->>'name', '')), '');
    begin
      v_recipe_id := nullif(v_line->>'recipe_id', '')::uuid;
    exception
      when others then
        raise exception 'INVALID_RECIPE_ID' using errcode = '22023';
    end;

    begin
      v_portions := coalesce(
        nullif(v_line->>'portions', '')::numeric,
        nullif(v_line->>'quantity', '')::numeric
      );
    exception
      when others then
        raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end;

    if v_pos_name is null or length(v_pos_name) > 200 then
      raise exception 'INVALID_POS_NAME' using errcode = '22023';
    end if;

    if v_recipe_id is null then
      raise exception 'RECIPE_REQUIRED' using errcode = '22023';
    end if;

    if v_portions is null
       or v_portions <= 0
       or v_portions > 1000000
       or round(v_portions, 4) <> v_portions then
      raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end if;

    select r.id, r.name, r.selling_price, r.workspace_id, r.venue_id
      into v_recipe
    from public.recipes r
    where r.id = v_recipe_id
      and r.venue_id = p_venue_id
      and r.workspace_id = v_workspace;

    if not found then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    insert into tmp_pos_sale_lines (pos_name, recipe_id, portions)
    values (v_pos_name, v_recipe_id, v_portions);

    insert into tmp_pos_recipe_portions (recipe_id, portions, price)
    values (v_recipe_id, v_portions, coalesce(v_recipe.selling_price, 0))
    on conflict (recipe_id) do update
      set portions = tmp_pos_recipe_portions.portions + excluded.portions;

    v_line_count := v_line_count + 1;
    v_portion_total := v_portion_total + v_portions;
  end loop;

  if v_line_count = 0 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  -- Build ingredient deductions from recipe_items only.
  for v_recipe in
    select recipe_id, portions from tmp_pos_recipe_portions
  loop
    for v_item in
      select ri.ingredient_id, ri.quantity, coalesce(i.price, 0) as unit_cost
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = v_recipe.recipe_id
        and i.venue_id = p_venue_id
        and i.workspace_id = v_workspace
    loop
      v_deduct := round(v_item.quantity * v_recipe.portions, 4);
      if v_deduct <= 0 then
        continue;
      end if;

      insert into tmp_pos_deductions (ingredient_id, qty, unit_cost)
      values (v_item.ingredient_id, v_deduct, v_item.unit_cost)
      on conflict (ingredient_id) do update
        set qty = round(tmp_pos_deductions.qty + excluded.qty, 4);
    end loop;
  end loop;

  -- Ensure + lock stock levels, then deduct (negative stock allowed).
  for v_item in
    select ingredient_id, qty, unit_cost
    from tmp_pos_deductions
    order by ingredient_id
  loop
    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      p_venue_id, v_workspace, v_item.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = p_venue_id
      and sl.ingredient_id = v_item.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    -- Roll used_today when the calendar day changed.
    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty - v_item.qty, 4);
    if p_sale_date = v_today then
      v_next_used := round(v_level.used_today + v_item.qty, 4);
    else
      v_next_used := v_level.used_today;
    end if;

    update public.stock_levels
    set
      qty = v_next_qty,
      used_today = v_next_used,
      used_on = v_today
    where id = v_level.id;

    insert into public.stock_moves (
      venue_id,
      workspace_id,
      ingredient_id,
      type,
      qty_delta,
      unit_cost,
      reason,
      note,
      sale_id,
      user_id,
      undone
    )
    values (
      p_venue_id,
      v_workspace,
      v_item.ingredient_id,
      'prodaja',
      -v_item.qty,
      v_item.unit_cost,
      'pos_import',
      left(trim(p_file_name), 200),
      v_sale_id,
      v_uid,
      false
    );
  end loop;

  insert into public.pos_imports (
    id,
    venue_id,
    workspace_id,
    sale_id,
    sale_date,
    file_name,
    file_sha256,
    status,
    line_count,
    portion_count,
    created_by
  )
  values (
    v_import_id,
    p_venue_id,
    v_workspace,
    v_sale_id,
    p_sale_date,
    trim(p_file_name),
    p_file_sha256,
    'applied',
    v_line_count,
    round(v_portion_total, 4),
    v_uid
  );

  insert into public.recipe_sales (
    venue_id,
    workspace_id,
    recipe_id,
    sale_id,
    import_id,
    sale_date,
    portions,
    price,
    pos_name,
    undone
  )
  select
    p_venue_id,
    v_workspace,
    sl.recipe_id,
    v_sale_id,
    v_import_id,
    p_sale_date,
    sl.portions,
    coalesce(rp.price, 0),
    sl.pos_name,
    false
  from tmp_pos_sale_lines sl
  join tmp_pos_recipe_portions rp on rp.recipe_id = sl.recipe_id;

  -- Remember mappings only for rows the client opted in.
  for v_remember in
    select value from jsonb_array_elements(coalesce(p_remember, '[]'::jsonb))
  loop
    v_pos_name := nullif(trim(coalesce(v_remember->>'pos_name', v_remember->>'name', '')), '');
    v_norm := public.normalize_pos_name(v_pos_name);
    if v_norm is null then
      continue;
    end if;

    v_action := coalesce(nullif(trim(v_remember->>'action'), ''), 'recipe');
    if v_action not in ('recipe', 'skip') then
      raise exception 'INVALID_REMEMBER_ACTION' using errcode = '22023';
    end if;

    v_recipe_id := null;
    if v_action = 'recipe' then
      begin
        v_recipe_id := nullif(v_remember->>'recipe_id', '')::uuid;
      exception
        when others then
          raise exception 'INVALID_REMEMBER_RECIPE' using errcode = '22023';
      end;
      if v_recipe_id is null then
        continue;
      end if;
      if not exists (
        select 1
        from public.recipes r
        where r.id = v_recipe_id
          and r.venue_id = p_venue_id
          and r.workspace_id = v_workspace
      ) then
        raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
      end if;
    end if;

    insert into public.pos_item_mappings (
      venue_id,
      workspace_id,
      pos_name,
      pos_name_norm,
      action,
      recipe_id
    )
    values (
      p_venue_id,
      v_workspace,
      left(v_pos_name, 200),
      v_norm,
      v_action,
      v_recipe_id
    )
    on conflict (venue_id, pos_name_norm) do update
      set
        pos_name = excluded.pos_name,
        action = excluded.action,
        recipe_id = excluded.recipe_id,
        updated_at = now();
  end loop;

  return jsonb_build_object(
    'import_id', v_import_id,
    'sale_id', v_sale_id,
    'line_count', v_line_count,
    'portion_count', round(v_portion_total, 4)
  );
end;
$$;

revoke all on function public.apply_pos_import(uuid, date, text, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_pos_import(uuid, date, text, text, jsonb, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- undo_pos_import — restore stock like undoSale(), flag rows undone
-- ---------------------------------------------------------------------------
create or replace function public.undo_pos_import(p_import_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_import public.pos_imports%rowtype;
  v_move record;
  v_level record;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_restore numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_move_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_import_id is null then
    raise exception 'IMPORT_REQUIRED' using errcode = '22023';
  end if;

  select * into v_import
  from public.pos_imports pi
  where pi.id = p_import_id
  for update;

  if not found then
    raise exception 'IMPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_import.workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_import.workspace_id, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if v_import.status = 'undone' then
    return jsonb_build_object(
      'import_id', v_import.id,
      'sale_id', v_import.sale_id,
      'status', 'undone',
      'already_undone', true
    );
  end if;

  for v_move in
    select sm.id, sm.ingredient_id, sm.qty_delta, sm.undone
    from public.stock_moves sm
    where sm.venue_id = v_import.venue_id
      and sm.sale_id = v_import.sale_id
      and sm.type = 'prodaja'
      and sm.undone = false
    order by sm.ingredient_id, sm.id
    for update
  loop
    v_restore := abs(v_move.qty_delta);

    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      v_import.venue_id, v_import.workspace_id, v_move.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = v_import.venue_id
      and sl.ingredient_id = v_move.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty + v_restore, 4);
    v_next_used := greatest(0, round(v_level.used_today - v_restore, 4));

    update public.stock_levels
    set qty = v_next_qty, used_today = v_next_used, used_on = v_today
    where id = v_level.id;

    update public.stock_moves
    set undone = true
    where id = v_move.id;

    v_move_count := v_move_count + 1;
  end loop;

  update public.recipe_sales
  set undone = true
  where import_id = v_import.id
    and undone = false;

  update public.pos_imports
  set status = 'undone', undone_at = now()
  where id = v_import.id;

  return jsonb_build_object(
    'import_id', v_import.id,
    'sale_id', v_import.sale_id,
    'status', 'undone',
    'moves_restored', v_move_count,
    'already_undone', false
  );
end;
$$;

revoke all on function public.undo_pos_import(uuid) from public, anon, authenticated;
grant execute on function public.undo_pos_import(uuid) to authenticated;

-- Realtime: stock_levels already published; keep that as the live stock feed.
-- pos_imports is read via query refresh after apply/undo.
-- END MIGRATION: 20261221120000_pos_import.sql

-- BEGIN MIGRATION: 20261222120000_normativ_sales.sql
-- =============================================================================
-- Phase 12: normativ_sales RPC for accounting norms
-- Aggregates non-undone recipe_sales for a venue + inclusive date range.
-- =============================================================================

create or replace function public.normativ_sales(
  p_venue_id uuid,
  p_from date,
  p_to date
)
returns table (
  recipe_id uuid,
  portions numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_from is null or p_to is null then
    raise exception 'INVALID_ARGS' using errcode = '22023';
  end if;

  if p_from > p_to then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'accounting_norms')
     and not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  return query
  select
    rs.recipe_id,
    sum(rs.portions)::numeric as portions
  from public.recipe_sales rs
  where rs.venue_id = p_venue_id
    and rs.workspace_id = v_workspace
    and rs.undone = false
    and rs.sale_date >= p_from
    and rs.sale_date <= p_to
  group by rs.recipe_id
  order by rs.recipe_id;
end;
$$;

revoke all on function public.normativ_sales(uuid, date, date) from public, anon, authenticated;
grant execute on function public.normativ_sales(uuid, date, date) to authenticated;
-- END MIGRATION: 20261222120000_normativ_sales.sql

-- BEGIN MIGRATION: 20261223120000_pilot_entitlements.sql
-- Phase 3: pilot request is not a grant. Paid access always beats a grant.
-- `?pilot=1` / signup metadata only stamps profiles.pilot_requested_at.
-- Ivan grants rows in public.pilot_access (service_role). Those map to Pro
-- when there is no paid subscription. manageSubscription stays false for
-- pure pilot so the Paddle portal is not offered.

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

revoke all on function public.request_pilot_access() from public, anon;
grant execute on function public.request_pilot_access() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_venue_name text;
  v_workspace_id uuid;
  v_pilot_requested boolean;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_venue_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'venue_name', '')), '');
  v_pilot_requested := lower(coalesce(new.raw_user_meta_data ->> 'pilot_requested', ''))
    in ('true', '1', 'yes', 'on');

  insert into public.profiles (id, full_name, pilot_requested_at)
  values (
    new.id,
    coalesce(v_full_name, ''),
    case when v_pilot_requested then now() else null end
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        pilot_requested_at = coalesce(public.profiles.pilot_requested_at, excluded.pilot_requested_at),
        updated_at = now()
    where public.profiles.full_name is distinct from excluded.full_name
       or (public.profiles.pilot_requested_at is null and excluded.pilot_requested_at is not null);

  select wm.workspace_id into v_workspace_id
  from public.workspace_members wm
  where wm.user_id = new.id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name, created_by)
    values ('Moja kuhinja', new.id)
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner')
    on conflict do nothing;
  end if;

  insert into public.venues (owner_id, name, workspace_id)
  select new.id, coalesce(v_venue_name, 'Moj lokal'), v_workspace_id
  where not exists (
    select 1 from public.venues v where v.owner_id = new.id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql
stable
set search_path = public
as $$
  with paid as (
    select
      case effective.plan when 'advanced' then 'business' else effective.plan end as plan,
      s as subscription,
      timing.in_grace and effective.plan <> 'free' as grace
    from public.subscriptions s
    cross join lateral (
      select coalesce(s.status = 'past_due' and now() < s.current_period_end + interval '72 hours', false) as in_grace,
             coalesce(s.status = 'canceled' and now() < s.current_period_end, false) as paid_canceled
    ) timing
    cross join lateral (
      select case
        when s.status in ('active', 'trialing') and s.paid_access_until > now()
          then coalesce(s.paid_access_plan, s.plan_key)
        when s.status in ('active', 'trialing') or timing.in_grace or timing.paid_canceled then s.plan_key
        else 'free'
      end as plan
    ) effective
    where s.user_id = p_user_id
    order by case effective.plan
        when 'business' then 4 when 'advanced' then 4 when 'team' then 3
        when 'pro' then 2 when 'starter' then 1 else 0 end desc,
      (s.status in ('active', 'trialing')) desc,
      s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
    limit 1
  ),
  grant_row as (
    select case
      when pa.plan = 'advanced' then 'business'
      when pa.plan in ('starter', 'pro', 'team', 'business') then pa.plan
      else 'pro'
    end as plan
    from public.pilot_access pa
    where pa.user_id = p_user_id
      and pa.starts_at <= now()
      and (pa.ends_at is null or pa.ends_at > now())
    limit 1
  )
  select q.plan, q.subscription, q.grace
  from (
    select 1 as pref, p.plan, p.subscription, p.grace
    from paid p
    where p.plan is not null and p.plan <> 'free'
    union all
    select 2, g.plan, null::public.subscriptions, false
    from grant_row g
    where not exists (
      select 1 from paid p where p.plan is not null and p.plan <> 'free'
    )
    union all
    select 3, 'free'::text, p.subscription, false
    from paid p
    where p.plan = 'free'
      and not exists (select 1 from grant_row)
  ) q
  order by q.pref
  limit 1
$$;

revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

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
  starter_plus boolean;
  member_limit integer;
  has_paddle boolean;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'team', 'business');
  member_limit := public.plan_member_limit(effective);
  has_paddle := (entitlement.subscription).paddle_subscription_id is not null;

  return jsonb_build_object(
    'plan', effective,
    'status', (entitlement.subscription).status,
    'trial_ends_at', (entitlement.subscription).trial_end,
    'current_period_end', (entitlement.subscription).current_period_end,
    'paddle_customer_id', (entitlement.subscription).paddle_customer_id,
    'grace', coalesce(entitlement.grace, false),
    'features', jsonb_build_object(
      'manageSubscription', effective <> 'free' and has_paddle,
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', starter_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;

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
    else false
  end;
end;
$$;

revoke all on function tenant_private.workspace_has_feature(uuid, text) from public, anon, authenticated;
-- END MIGRATION: 20261223120000_pilot_entitlements.sql

-- BEGIN MIGRATION: 20261224120000_billing_lock_rpc.sql
-- PostgREST matches JSON strings to text arguments. The uuid token parameter
-- made claim_billing_lock missing from the schema cache (PGRST202), which
-- blocked every Paddle checkout. Keep the stored token as uuid.
create table if not exists public.billing_locks (
  key text primary key,
  token uuid not null,
  expires_at timestamptz not null,
  authorized_session_id uuid
);
alter table public.billing_locks enable row level security;
revoke all on public.billing_locks from public, anon, authenticated;
grant all on public.billing_locks to service_role;

drop function if exists public.claim_billing_lock(text, uuid);
drop function if exists public.release_billing_lock(text, uuid);
drop function if exists public.claim_billing_lock(text, text);
drop function if exists public.release_billing_lock(text, text);

create function public.claim_billing_lock(p_key text, p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  claimed integer;
begin
  insert into public.billing_locks as held(key, token, expires_at)
    values (p_key, p_token::uuid, clock_timestamp() + interval '5 minutes')
  on conflict (key) do update
    set token = excluded.token, expires_at = excluded.expires_at, authorized_session_id = null
    where held.expires_at <= clock_timestamp();
  get diagnostics claimed = row_count;
  return claimed > 0;
end
$$;

create function public.release_billing_lock(p_key text, p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.billing_locks where key = p_key and token = p_token::uuid
$$;

revoke all on function public.claim_billing_lock(text, text) from public, anon, authenticated;
revoke all on function public.release_billing_lock(text, text) from public, anon, authenticated;
grant execute on function public.claim_billing_lock(text, text) to service_role;
grant execute on function public.release_billing_lock(text, text) to service_role;

notify pgrst, 'reload schema';
-- END MIGRATION: 20261224120000_billing_lock_rpc.sql

-- BEGIN MIGRATION: 20261225120000_billing_active_trialing_reconcile.sql
-- Active and trialing Paddle snapshots for a mapped customer may be inserted
-- without a live paddle_checkout_authorizations row (webhook race, success-page
-- reconcile, checkout recovery). Non-entitled first inserts still require auth.
-- get_entitlements exposes profiles.paddle_customer_id when no subscription row
-- carries it yet, so the customer portal can open before the first sync lands.

create or replace function public.apply_paddle_subscription(
  p_event_id text, p_occurred_at timestamptz, p_transaction_id text, p_subscription jsonb,
  p_event_type text default 'subscription.legacy'
) returns text language plpgsql security definer set search_path = '' as $$
declare
  snapshot public.subscriptions;
  owner_id uuid;
  entitlement record;
  entitled boolean;
begin
  if exists (select from public.billing_events where id = p_event_id) then return 'duplicate'; end if;

  snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);
  snapshot.price_id := coalesce(snapshot.price_id, p_subscription ->> 'paddle_price_id');
  select id into owner_id from public.profiles where paddle_customer_id = snapshot.paddle_customer_id;
  if not found then return 'unknown_customer'; end if;
  if snapshot.user_id is not null and snapshot.user_id <> owner_id then return 'unauthorized_checkout'; end if;
  perform from auth.users where id = owner_id for key share;
  if not found then return 'unknown_customer'; end if;
  perform from public.profiles where id = owner_id
    and paddle_customer_id = snapshot.paddle_customer_id for update;
  if not found then return 'unknown_customer'; end if;

  entitled := snapshot.status in ('active', 'trialing');

  if not exists (
    select from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
      and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id
  ) then
    if p_transaction_id is not null then
      update public.paddle_checkout_authorizations set subscription_id = snapshot.paddle_subscription_id
        where transaction_id = p_transaction_id and customer_id = snapshot.paddle_customer_id
          and user_id = owner_id and price_id = snapshot.price_id
          and (subscription_id is null or subscription_id = snapshot.paddle_subscription_id);
      -- Stale or missing authorization must not block entitled snapshots for a
      -- customer already bound on profiles.
      if not found and not entitled then return 'unauthorized_checkout'; end if;
    elsif not entitled then
      return 'awaiting_checkout';
    end if;
  end if;

  if snapshot.price_id is null then
    select price_id, plan_key into snapshot.price_id, snapshot.plan_key
      from public.subscriptions where paddle_subscription_id = snapshot.paddle_subscription_id
        and user_id = owner_id and paddle_customer_id = snapshot.paddle_customer_id;
  end if;

  insert into public.billing_events(id, event_type) values (p_event_id, p_event_type)
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  insert into public.subscriptions as existing (
    user_id, paddle_customer_id, paddle_subscription_id, price_id, paddle_event_at,
    plan_key, status, current_period_start, current_period_end, trial_end, canceled_at,
    cancel_at_period_end, paid_access_plan, paid_access_until
  ) values (
    owner_id, snapshot.paddle_customer_id, snapshot.paddle_subscription_id, snapshot.price_id,
    p_occurred_at, snapshot.plan_key, snapshot.status, snapshot.current_period_start,
    snapshot.current_period_end, snapshot.trial_end,
    case when snapshot.status = 'canceled' then coalesce(snapshot.canceled_at, p_occurred_at) end,
    snapshot.cancel_at_period_end, snapshot.paid_access_plan, snapshot.paid_access_until
  )
  on conflict (paddle_subscription_id) do update set
    paddle_event_at = excluded.paddle_event_at,
    price_id = excluded.price_id,
    plan_key = excluded.plan_key,
    status = excluded.status,
    current_period_start = excluded.current_period_start,
    current_period_end = case
      when excluded.status = 'canceled' and existing.status <> 'trialing'
        then greatest(excluded.current_period_end, existing.current_period_end)
      when excluded.status = 'past_due' and existing.status <> 'trialing'
        then coalesce(excluded.current_period_end, existing.current_period_end)
      else excluded.current_period_end end,
    trial_end = excluded.trial_end,
    canceled_at = excluded.canceled_at,
    cancel_at_period_end = excluded.cancel_at_period_end,
    paid_access_plan = excluded.paid_access_plan,
    paid_access_until = excluded.paid_access_until
  where (existing.paddle_event_at is null or existing.paddle_event_at < excluded.paddle_event_at)
    and existing.user_id = excluded.user_id and existing.paddle_customer_id = excluded.paddle_customer_id;

  if found then
    select * into entitlement from public.billing_entitlement_row(owner_id);
    update public.profiles set plan = coalesce(entitlement.plan, 'free'),
      plan_expires_at = case when entitlement.grace
        then (entitlement.subscription).current_period_end + interval '72 hours'
        when entitlement.plan <> 'free' then (entitlement.subscription).current_period_end end
    where id = owner_id;
  end if;
  return 'processed';
end
$$;

revoke all on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.apply_paddle_subscription(text, timestamptz, text, jsonb, text) to service_role;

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
  starter_plus boolean;
  member_limit integer;
  has_paddle boolean;
  profile_customer text;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into entitlement from public.billing_entitlement_row(p_user_id);
  effective := coalesce(entitlement.plan, 'free');
  pro_plus := effective in ('pro', 'team', 'business');
  starter_plus := effective in ('starter', 'pro', 'team', 'business');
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
      'schedule', effective <> 'free',
      'priceHistory', pro_plus,
      'foodCostVariance', pro_plus,
      'foodCostAlarm', starter_plus,
      'stockAlerts', starter_plus,
      'purchaseOrders', pro_plus,
      'basicReports', pro_plus,
      'prepListPdf', effective <> 'free',
      'stockWriteOff', effective <> 'free',
      'stockRestock', effective <> 'free',
      'stockInventory', pro_plus,
      'teamMembers', effective <> 'free',
      'allergens', starter_plus,
      'pos_import', pro_plus,
      'accounting_norms', pro_plus,
      'wasteLog', starter_plus,
      'waste_log', starter_plus,
      'wasteExportCsv', starter_plus,
      'waste_export_csv', starter_plus,
      'wasteExportPdfXlsx', pro_plus,
      'waste_export_pdf_xlsx', pro_plus
    ),
    'limits', jsonb_build_object(
      'recipes', case when effective = 'free' then 5 end,
      'ingredients', case when effective = 'free' then 20 end,
      'templates', case effective when 'free' then 1 when 'starter' then 3 end,
      'timers', case when not pro_plus then 2 end,
      'stockItems', case effective when 'free' then 10 when 'starter' then 40 end,
      'locations', case when effective = 'business' then null else 1 end,
      'members', member_limit
    )
  );
end;
$$;

revoke all on function public.get_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.get_entitlements(uuid) to authenticated;
-- END MIGRATION: 20261225120000_billing_active_trialing_reconcile.sql

-- BEGIN MIGRATION: 20261226120000_venue_target_food_cost.sql
-- =============================================================================
-- Tabla: per-venue target food cost band + manual sales in recipe_sales
-- Decisions (Ivan, 30.11.2026):
--   * target is a min–max range per venue, default 28–32 % (of net price)
--   * "Unesi prodaju" also writes recipe_sales (same sale_id, Belgrade today,
--     price = recipes.selling_price_net)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- venues.target_food_cost_min_pct / target_food_cost_max_pct
-- ---------------------------------------------------------------------------
alter table public.venues
  add column if not exists target_food_cost_min_pct numeric(5, 2) not null default 28,
  add column if not exists target_food_cost_max_pct numeric(5, 2) not null default 32;

alter table public.venues
  drop constraint if exists venues_target_food_cost_range_check;

alter table public.venues
  add constraint venues_target_food_cost_range_check
  check (
    target_food_cost_min_pct > 0
    and target_food_cost_max_pct <= 100
    and target_food_cost_min_pct < target_food_cost_max_pct
  );

comment on column public.venues.target_food_cost_min_pct is
  'Lower bound of the venue target food cost band (% of net selling price).';
comment on column public.venues.target_food_cost_max_pct is
  'Upper bound of the venue target food cost band (% of net selling price). Above = over target.';

-- Column grant: keep name, add the two target columns. Never owner_id / workspace_id.
-- RLS policy venues_update_manager (is_member(workspace_id, 'manager')) is unchanged.
revoke update on public.venues from public, anon, authenticated;
grant update (name, target_food_cost_min_pct, target_food_cost_max_pct)
  on public.venues to authenticated;

-- ---------------------------------------------------------------------------
-- recipe_sales: one manual row per (sale_id, recipe_id).
-- Manual rows are the only ones with import_id null AND pos_name null:
-- pos_import_sale always writes import_id + a non-null pos_name, and if a
-- pos_imports row is deleted (import_id -> null) pos_name stays set, so POS
-- rows never fall under this index. Before this migration no manual rows exist.
-- ---------------------------------------------------------------------------
create unique index if not exists recipe_sales_manual_sale_recipe_uidx
  on public.recipe_sales (sale_id, recipe_id)
  where import_id is null and pos_name is null;

-- ---------------------------------------------------------------------------
-- record_manual_sale — mirror a "Unesi prodaju" stock sale into recipe_sales.
--
-- Permission matches the stock sale itself: stock_moves insert needs
-- is_member(workspace, 'chef') (policy stock_moves_insert_chef), so cooks
-- cannot record stock sales today and cannot record recipe_sales either.
--
-- The stock sale must be the caller's own fresh manual sale:
--   * stock_moves type 'prodaja', same venue + sale_id, not undone
--   * not a POS import (reason is distinct from 'pos_import', no pos_imports row)
--   * created within the last 15 minutes
--   * no move of the sale belongs to another user (user_id is only stored on
--     plans with stockMoveAudit; when it is null we cannot prove ownership —
--     see the residual-risk note in the report)
-- Price is always read on the server from recipes.selling_price_net.
-- Idempotent per sale_id (advisory lock + venue-scoped exists + unique index).
-- ---------------------------------------------------------------------------
create or replace function public.record_manual_sale(
  p_venue_id uuid,
  p_sale_id uuid,
  p_lines jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_line jsonb;
  v_recipe_text text;
  v_portions numeric;
  v_total numeric := 0;
  v_recipes uuid[] := '{}';
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_sale_id is null then
    raise exception 'VENUE_AND_SALE_REQUIRED' using errcode = '22023';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 200 then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  -- Ordered validation: each check runs only after the previous one passed,
  -- so casts never see the wrong JSON type.
  for v_line in select e from jsonb_array_elements(p_lines) e loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    v_recipe_text := v_line->>'recipe_id';
    if v_recipe_text is null
       or v_recipe_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    if coalesce(jsonb_typeof(v_line->'portions'), '') <> 'number' then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    -- Round like recipe_sales.portions numeric(14,4) before range checks, so a
    -- tiny value cannot pass '> 0' and then fail the table check on insert.
    v_portions := round((v_line->>'portions')::numeric, 4);
    if v_portions <= 0 or v_portions > 10000 then
      raise exception 'INVALID_LINES' using errcode = '22023';
    end if;
    if v_recipe_text::uuid = any (v_recipes) then
      raise exception 'DUPLICATE_RECIPE' using errcode = '22023';
    end if;
    v_recipes := v_recipes || v_recipe_text::uuid;
    v_total := v_total + v_portions;
  end loop;

  if v_total > 10000 then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  -- Serialize concurrent calls for the same sale (released at commit).
  perform pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));

  if not exists (
    select 1
    from public.stock_moves m
    where m.venue_id = p_venue_id
      and m.sale_id = p_sale_id
      and m.type = 'prodaja'
      and not m.undone
      and m.reason is distinct from 'pos_import'
      and m.created_at > now() - interval '15 minutes'
      and (m.user_id is null or m.user_id = v_uid)
  )
  or exists (
    select 1
    from public.stock_moves m
    where m.sale_id = p_sale_id
      and (
        m.venue_id <> p_venue_id
        or m.reason is not distinct from 'pos_import'
        or (m.user_id is not null and m.user_id <> v_uid)
      )
  )
  or exists (select 1 from public.pos_imports pi where pi.sale_id = p_sale_id) then
    raise exception 'SALE_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Idempotent: a sale is mirrored once.
  if exists (
    select 1 from public.recipe_sales rs
    where rs.venue_id = p_venue_id and rs.sale_id = p_sale_id
  ) then
    return 0;
  end if;

  insert into public.recipe_sales (
    venue_id, workspace_id, recipe_id, sale_id, import_id,
    sale_date, portions, price, pos_name, undone
  )
  select
    p_venue_id,
    v_workspace,
    r.id,
    p_sale_id,
    null,
    v_today,
    round((e->>'portions')::numeric, 4),
    greatest(coalesce(r.selling_price_net, 0), 0),
    null,
    false
  from jsonb_array_elements(p_lines) e
  join public.recipes r
    on r.id = (e->>'recipe_id')::uuid
   and r.venue_id = p_venue_id
  on conflict (sale_id, recipe_id) where import_id is null and pos_name is null
  do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.record_manual_sale(uuid, uuid, jsonb) from public, anon;
grant execute on function public.record_manual_sale(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- undo_manual_sale — keep recipe_sales consistent with undoSale().
-- Same role as undoing the stock sale (stock_moves update needs 'chef'), and
-- only after the stock sale itself is undone, so recipe_sales can never be
-- hidden while the stock deduction is still live. UI order: undoSale() first,
-- then this. Only touches manual rows; POS imports keep their own undo.
-- ---------------------------------------------------------------------------
create or replace function public.undo_manual_sale(
  p_venue_id uuid,
  p_sale_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_sale_id is null then
    raise exception 'VENUE_AND_SALE_REQUIRED' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));

  if exists (
    select 1
    from public.stock_moves m
    where m.venue_id = p_venue_id
      and m.sale_id = p_sale_id
      and m.type = 'prodaja'
      and not m.undone
  ) then
    raise exception 'SALE_NOT_UNDONE' using errcode = '55000';
  end if;

  update public.recipe_sales rs
  set undone = true
  where rs.venue_id = p_venue_id
    and rs.sale_id = p_sale_id
    and rs.import_id is null
    and rs.pos_name is null
    and not rs.undone;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.undo_manual_sale(uuid, uuid) from public, anon;
grant execute on function public.undo_manual_sale(uuid, uuid) to authenticated;
-- END MIGRATION: 20261226120000_venue_target_food_cost.sql

-- BEGIN MIGRATION: 20261227120000_admin_panel_core.sql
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
-- END MIGRATION: 20261227120000_admin_panel_core.sql

-- BEGIN MIGRATION: 20261227120100_manual_entitlements.sql
-- manual_entitlements + entitlement merge (manual plan wins over Paddle; binding, round 2).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- manual_entitlements: admin-granted plans, separate from Paddle data.
-- Binding (Ivan, round 2): an ACTIVE manual grant sets the effective plan,
-- even over an active Paddle subscription. Paddle rows are never touched.
-- When the grant expires or is revoked, the Paddle/grace logic applies, else Free.
-- =====================================================================

create table if not exists public.manual_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('starter', 'pro', 'team', 'business')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  reason text not null check (char_length(btrim(reason)) > 0),
  granted_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text,
  source text not null default 'admin' check (source in ('admin', 'pilot_access')),
  constraint manual_entitlements_window check (ends_at is null or ends_at > starts_at)
);
create index if not exists manual_entitlements_user_idx
  on public.manual_entitlements (user_id, starts_at desc) where revoked_at is null;
create index if not exists manual_entitlements_ends_at_idx
  on public.manual_entitlements (ends_at) where revoked_at is null;
-- Idempotency marker for the pilot_access copy.
create unique index if not exists manual_entitlements_pilot_source_key
  on public.manual_entitlements (user_id, plan, starts_at, coalesce(ends_at, 'infinity'::timestamptz))
  where source = 'pilot_access';

-- At most one non-revoked grant per user may overlap in time (covers "one active").
create or replace function public.manual_entitlements_no_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.revoked_at is not null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('manual_entitlements:' || new.user_id::text));
  if exists (
    select 1 from public.manual_entitlements m
    where m.user_id = new.user_id
      and m.id <> new.id
      and m.revoked_at is null
      and tstzrange(m.starts_at, coalesce(m.ends_at, 'infinity'::timestamptz))
          && tstzrange(new.starts_at, coalesce(new.ends_at, 'infinity'::timestamptz))
  ) then
    raise exception 'MANUAL_GRANT_OVERLAP' using errcode = '23P01';
  end if;
  return new;
end
$fn$;

drop trigger if exists manual_entitlements_no_overlap on public.manual_entitlements;
create trigger manual_entitlements_no_overlap
  before insert or update of starts_at, ends_at, revoked_at, user_id on public.manual_entitlements
  for each row execute function public.manual_entitlements_no_overlap();

alter table public.manual_entitlements enable row level security;
alter table public.manual_entitlements force row level security;
revoke all on table public.manual_entitlements from public, anon, authenticated, service_role;
grant select on table public.manual_entitlements to authenticated;
drop policy if exists manual_entitlements_select_support on public.manual_entitlements;
create policy manual_entitlements_select_support on public.manual_entitlements
  for select to authenticated
  using (public.admin_has('support'));
revoke all on function public.manual_entitlements_no_overlap() from public, anon, authenticated;

-- Currently active manual grant (or none).
create or replace function public.active_manual_entitlement(p_user_id uuid)
returns public.manual_entitlements
language sql
stable
security definer
set search_path = ''
as $fn$
  select m.*
  from public.manual_entitlements m
  where m.user_id = p_user_id
    and m.revoked_at is null
    and m.starts_at <= now()
    and (m.ends_at is null or m.ends_at > now())
  order by m.starts_at desc, m.created_at desc
  limit 1
$fn$;
revoke all on function public.active_manual_entitlement(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Entitlement merge. Same signature and Paddle logic as
-- 20261223120000_pilot_entitlements.sql; pilot_access is no longer read.
-- ---------------------------------------------------------------------
create or replace function public.billing_entitlement_row(p_user_id uuid)
returns table (plan text, subscription public.subscriptions, grace boolean)
language sql
stable
set search_path = public
as $fn$
  with paid as (
    select
      case effective.plan when 'advanced' then 'business' else effective.plan end as plan,
      s as subscription,
      timing.in_grace and effective.plan <> 'free' as grace
    from public.subscriptions s
    cross join lateral (
      select coalesce(s.status = 'past_due' and now() < s.current_period_end + interval '72 hours', false) as in_grace,
             coalesce(s.status = 'canceled' and now() < s.current_period_end, false) as paid_canceled
    ) timing
    cross join lateral (
      select case
        when s.status in ('active', 'trialing') and s.paid_access_until > now()
          then coalesce(s.paid_access_plan, s.plan_key)
        when s.status in ('active', 'trialing') or timing.in_grace or timing.paid_canceled then s.plan_key
        else 'free'
      end as plan
    ) effective
    where s.user_id = p_user_id
    order by case effective.plan
        when 'business' then 4 when 'advanced' then 4 when 'team' then 3
        when 'pro' then 2 when 'starter' then 1 else 0 end desc,
      (s.status in ('active', 'trialing')) desc,
      s.paddle_event_at desc nulls last, s.current_period_end desc nulls last, s.created_at desc, s.id
    limit 1
  ),
  manual as (
    select m.plan
    from public.manual_entitlements m
    where m.user_id = p_user_id
      and m.revoked_at is null
      and m.starts_at <= now()
      and (m.ends_at is null or m.ends_at > now())
    order by m.starts_at desc, m.created_at desc
    limit 1
  )
  select q.plan, q.subscription, q.grace
  from (
    -- 1. Active manual grant wins; keep the Paddle row so manageSubscription
    --    stays true while Paddle keeps billing.
    select 1 as pref, m.plan, (select p.subscription from paid p) as subscription, false as grace
    from manual m
    union all
    select 2, p.plan, p.subscription, p.grace
    from paid p
    where p.plan is not null and p.plan <> 'free'
      and not exists (select 1 from manual)
    union all
    select 3, 'free'::text, p.subscription, false
    from paid p
    where p.plan = 'free'
      and not exists (select 1 from manual)
  ) q
  order by q.pref
  limit 1
$fn$;
revoke all on function public.billing_entitlement_row(uuid) from public, anon, authenticated;

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261227120100_manual_entitlements.sql

-- BEGIN MIGRATION: 20261227120200_migrate_pilot_access.sql
-- Idempotent data migration: pilot_access -> manual_entitlements (binding, round 2).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Binding (Ivan, round 2): copy pilot_access into manual_entitlements.
-- Idempotent: rows already copied are matched by (user_id, plan, starts_at,
-- ends_at, source = 'pilot_access'); a second run inserts 0 rows and writes
-- no audit row. A pilot that would overlap an existing manual grant is
-- skipped and listed in the audit metadata. pilot_access itself is left in
-- place (deprecated; dropped in a follow-up).
-- =====================================================================
do $copy$
declare
  v_copied integer := 0;
  v_skipped uuid[] := '{}';
  r record;
begin
  if to_regclass('public.pilot_access') is null then
    return;
  end if;

  for r in
    select pa.user_id,
      case
        when pa.plan = 'advanced' then 'business'
        when pa.plan in ('starter', 'pro', 'team', 'business') then pa.plan
        else 'pro'
      end as plan,
      pa.starts_at,
      pa.ends_at,
      coalesce(nullif(btrim(pa.note), ''), 'Migracija iz pilot_access') as reason
    from public.pilot_access pa
    where exists (select 1 from auth.users u where u.id = pa.user_id)
    order by pa.starts_at, pa.user_id
  loop
    if exists (
      select 1 from public.manual_entitlements m
      where m.source = 'pilot_access'
        and m.user_id = r.user_id
        and m.plan = r.plan
        and m.starts_at = r.starts_at
        and m.ends_at is not distinct from r.ends_at
    ) then
      continue;
    end if;
    if r.ends_at is not null and r.ends_at <= r.starts_at then
      v_skipped := v_skipped || r.user_id;
      continue;
    end if;
    if exists (
      select 1 from public.manual_entitlements m
      where m.user_id = r.user_id
        and m.revoked_at is null
        and tstzrange(m.starts_at, coalesce(m.ends_at, 'infinity'::timestamptz))
            && tstzrange(r.starts_at, coalesce(r.ends_at, 'infinity'::timestamptz))
    ) then
      v_skipped := v_skipped || r.user_id;
      continue;
    end if;
    insert into public.manual_entitlements (user_id, plan, starts_at, ends_at, reason, granted_by, source)
    values (r.user_id, r.plan, r.starts_at, r.ends_at, r.reason, null, 'pilot_access');
    v_copied := v_copied + 1;
  end loop;

  -- One system row per effective run: re-runs that copy nothing and only
  -- re-detect the same skipped pilots do not log again.
  if v_copied > 0 or (cardinality(v_skipped) > 0 and not exists (
    select 1 from public.admin_audit_log l where l.action = 'migrate_pilot_access'
  )) then
    perform public.admin_audit_system(
      'migrate_pilot_access',
      'Migracija pilot_access u manual_entitlements',
      'Migracija pilot_access u manual_entitlements',
      jsonb_build_object('copied', v_copied, 'skipped', cardinality(v_skipped), 'skipped_user_ids', to_jsonb(v_skipped))
    );
  end if;
end
$copy$;

comment on table public.pilot_access is
  'DEPRECATED: copied into public.manual_entitlements (20261227120200). Not read by billing_entitlement_row; drop in a follow-up.';

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261227120200_migrate_pilot_access.sql

-- BEGIN MIGRATION: 20261227120300_admin_panel_rpcs.sql
-- Admin panel loaders and mutations (definer RPCs, role + aal2 + step-up checks).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Admin panel RPCs. Every function calls public.admin_require(min, fresh)
-- first: role from app_admins (never from the client), aal2 session, and a
-- TOTP verification in the last 5 minutes for dangerous actions.
-- Reader-facing loaders return aggregates only (no names, emails, venues).
-- =====================================================================

-- Indexes used by the loaders.
create index if not exists profiles_created_at_idx on public.profiles (created_at);
create index if not exists subscriptions_status_plan_price_idx on public.subscriptions (status, plan_key, price_id);
create index if not exists workspace_members_workspace_user_idx on public.workspace_members (workspace_id, user_id);
create index if not exists venues_owner_created_idx on public.venues (owner_id, created_at);

-- Who am I (no aal2 required; used to route to enrollment). Own data only.
create or replace function public.admin_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.app_admin_role();
begin
  if auth.uid() is null or v_role is null then
    return jsonb_build_object('role', null);
  end if;
  return jsonb_build_object(
    'role', v_role,
    'name', public.admin_actor_name(auth.uid()),
    'email', (select u.email from auth.users u where u.id = auth.uid()),
    'aal2', public.admin_jwt_is_aal2()
  );
end
$fn$;

-- Venue label for an account: "{first venue}" or "{first venue} · {n} lokala".
create or replace function public.admin_account_venue_label(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when count(*) = 0 then null
    when count(*) = 1 then min(v.name)
    else (array_agg(v.name order by v.created_at, v.id))[1] || ' · ' || count(*) || ' lokala'
  end
  from public.venues v
  where v.owner_id = p_user_id
$fn$;

-- Active venues (binding): a member (or the owner) signed in within 7 days.
create or replace function public.admin_active_venue_count(p_since timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $fn$
  select count(distinct v.id)
  from public.venues v
  where exists (
    select 1
    from auth.users u
    where u.last_sign_in_at >= p_since
      and (
        exists (
          select 1 from public.workspace_members wm
          where wm.workspace_id = v.workspace_id and wm.user_id = u.id
        )
        or v.owner_id = u.id
      )
  )
$fn$;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('reader');
  v_support boolean := public.app_admin_rank(v_role) >= 2;
  v_today date := (now() at time zone 'Europe/Belgrade')::date;
  v_month_base timestamptz := (date_trunc('month', (now() at time zone 'Europe/Belgrade')) - interval '1 month') at time zone 'Europe/Belgrade';
  v_settings jsonb;
  v_result jsonb;
begin
  v_settings := public.app_public_settings();

  with total as (select count(*) as n from public.profiles),
  series as (
    select d::date as day,
      (select count(*) from public.profiles p
        where (p.created_at at time zone 'Europe/Belgrade')::date = d::date) as registrations,
      -- last_sign_in_at keeps only the latest sign-in, so this daily line is a
      -- lower bound for days before each user's current last login.
      (select count(distinct v.id) from public.venues v
        where exists (
          select 1 from auth.users u
          where (u.last_sign_in_at at time zone 'Europe/Belgrade')::date = d::date
            and (exists (select 1 from public.workspace_members wm
                          where wm.workspace_id = v.workspace_id and wm.user_id = u.id)
                 or v.owner_id = u.id))) as active_venues
    from generate_series(v_today - 29, v_today, interval '1 day') d
  ),
  manual_active as (
    select m.user_id, m.plan, m.ends_at from public.manual_entitlements m
    where m.revoked_at is null and m.starts_at <= now() and (m.ends_at is null or m.ends_at > now())
  ),
  paddle_active as (
    select distinct on (s.user_id) s.user_id, s.plan_key
    from public.subscriptions s
    where s.status in ('active', 'trialing') and s.plan_key <> 'free'
    order by s.user_id, s.updated_at desc
  ),
  expired_manual as (
    select m.user_id, m.ends_at from public.manual_entitlements m
    where m.revoked_at is null and m.ends_at <= now() and m.ends_at > now() - interval '30 days'
      and not exists (select 1 from manual_active a where a.user_id = m.user_id)
  )
  select jsonb_build_object(
    'role', v_role,
    'now', now(),
    'settings', v_settings || jsonb_build_object(
      'maintenance_auto_off_at', (select s.maintenance_auto_off_at from public.app_settings s where s.id),
      'maintenance_last_on_at', (select s.maintenance_last_on_at from public.app_settings s where s.id),
      'maintenance_last_off_at', (select s.maintenance_last_off_at from public.app_settings s where s.id),
      'maintenance_last_by', case when v_support then (select s.maintenance_last_by from public.app_settings s where s.id) else null end
    ),
    'last_changes', case when v_support then (
      select coalesce(jsonb_object_agg(x.action, jsonb_build_object(
        'at', x.occurred_at, 'by', x.actor_name, 'reason', x.reason)), '{}'::jsonb)
      from (
        select distinct on (l.action) l.action, l.occurred_at, l.actor_name, l.reason
        from public.admin_audit_log l
        where l.action in ('settings.login_off', 'settings.signup_off', 'settings.confirmation_off', 'settings.maintenance_on')
        order by l.action, l.occurred_at desc
      ) x) else null end,
    'kpis', jsonb_build_object(
      'total_users', (select n from total),
      'new_30d', (select count(*) from public.profiles p where p.created_at >= now() - interval '30 days'),
      'new_today', (select registrations from series where day = v_today),
      'new_7d', (select coalesce(sum(registrations), 0) from series where day > v_today - 7),
      'venues_total', (select count(*) from public.venues),
      'active_venues_7d', public.admin_active_venue_count(now() - interval '7 days')
    ),
    'series', (select jsonb_agg(jsonb_build_object('day', day, 'registrations', registrations,
      'active_venues', active_venues) order by day) from series),
    'subscriptions', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id,
        'status', g.status, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, s.status, count(*) as n from public.subscriptions s
            where s.status in ('active', 'trialing', 'past_due') group by 1, 2, 3) g),
    -- Approximation for the MoM delta: subscriptions that existed and were not
    -- canceled on the first day of the previous month (current price_id).
    'subscriptions_base', jsonb_build_object('at', v_month_base, 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, count(*) as n from public.subscriptions s
            where s.created_at <= v_month_base
              and (s.canceled_at is null or s.canceled_at > v_month_base)
              and s.plan_key <> 'free'
            group by 1, 2) g)),
    'plan_mix', jsonb_build_object(
      'paddle', (select coalesce(jsonb_object_agg(x.plan_key, x.n), '{}'::jsonb) from (
        select p.plan_key, count(*) as n from paddle_active p
        where not exists (select 1 from manual_active m where m.user_id = p.user_id) group by 1) x),
      'manual', (select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb) from (
        select m.plan, count(*) as n from manual_active m group by 1) x)
    ),
    'attention', jsonb_build_object(
      'manual_expired', (select count(*) from expired_manual),
      'manual_expired_example', case when v_support then (
        select jsonb_build_object('label', public.admin_account_venue_label(e.user_id), 'ended_at', e.ends_at)
        from expired_manual e order by e.ends_at desc limit 1) else null end,
      'manual_expiring_7d', (select count(*) from manual_active m where m.ends_at <= now() + interval '7 days'),
      'failed_payments', (select count(*) from public.subscriptions s where s.status = 'past_due'),
      'failed_oldest_at', (select min(coalesce(s.paddle_event_at, s.updated_at)) from public.subscriptions s where s.status = 'past_due'),
      'unconfirmed_48h', (select count(*) from auth.users u
        where u.email_confirmed_at is null and u.created_at < now() - interval '48 hours'
          and coalesce(u.is_anonymous, false) = false)
    ),
    'recent_actions', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'summary', l.summary,
        'actor', l.actor_name, 'at', l.occurred_at, 'dangerous', l.dangerous) order by l.occurred_at desc), '[]'::jsonb)
      from (select * from public.admin_audit_log order by occurred_at desc limit 4) l) else null end
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_paketi()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('reader');
  v_support boolean := public.app_admin_rank(v_role) >= 2;
begin
  return jsonb_build_object(
    'role', v_role,
    'total_users', (select count(*) from public.profiles),
    'subscriptions', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', g.plan_key, 'price_id', g.price_id,
        'status', g.status, 'count', g.n)), '[]'::jsonb)
      from (select s.plan_key, s.price_id, s.status, count(*) as n from public.subscriptions s
            where s.status in ('active', 'trialing', 'past_due') group by 1, 2, 3) g),
    'paid_accounts', (select count(distinct s.user_id) from public.subscriptions s
      where s.status in ('active', 'trialing') and s.plan_key <> 'free'),
    'manual', (select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb) from (
      select m.plan, count(*) as n from public.manual_entitlements m
      where m.revoked_at is null and m.starts_at <= now() and (m.ends_at is null or m.ends_at > now())
      group by 1) x),
    'manual_expiring_14d', (select count(*) from public.manual_entitlements m
      where m.revoked_at is null and m.starts_at <= now() and m.ends_at > now() and m.ends_at <= now() + interval '14 days'),
    'failed', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', s.user_id, 'label', coalesce(public.admin_account_venue_label(s.user_id), public.admin_actor_name(s.user_id)),
        'plan', s.plan_key, 'price_id', s.price_id, 'since', coalesce(s.paddle_event_at, s.updated_at))
        order by coalesce(s.paddle_event_at, s.updated_at)), '[]'::jsonb)
      from public.subscriptions s where s.status = 'past_due')
    else null end,
    'failed_rows', (select count(*) from public.subscriptions s where s.status = 'past_due'),
    'failed_price_ids', (select coalesce(jsonb_agg(jsonb_build_object('plan', s.plan_key, 'price_id', s.price_id)), '[]'::jsonb)
      from public.subscriptions s where s.status = 'past_due'),
    'expiring', case when v_support then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'label', coalesce(public.admin_account_venue_label(m.user_id), public.admin_actor_name(m.user_id)),
        'plan', m.plan, 'ends_at', m.ends_at,
        'granted_by', case when m.granted_by is null then 'Sistem' else public.admin_actor_name(m.granted_by) end)
        order by m.ends_at), '[]'::jsonb)
      from public.manual_entitlements m
      where m.revoked_at is null and m.ends_at is not null
        and m.ends_at <= now() + interval '60 days' and m.ends_at > now() - interval '30 days'
        and not exists (
          select 1 from public.manual_entitlements a
          where a.user_id = m.user_id and a.id <> m.id and a.revoked_at is null
            and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
            and m.ends_at <= now()))
    else null end
  );
end
$fn$;

create or replace function public.admin_account_status(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when exists (select 1 from public.account_suspensions s where s.user_id = p_user_id and s.lifted_at is null) then 'suspended'
    when exists (select 1 from public.subscriptions s where s.user_id = p_user_id and s.status = 'past_due') then 'past_due'
    when exists (select 1 from public.manual_entitlements m where m.user_id = p_user_id and m.revoked_at is null
                   and m.ends_at <= now() and m.ends_at > now() - interval '30 days')
         and public.active_manual_entitlement(p_user_id) is null then 'manual_expired'
    when exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is null) then 'unconfirmed'
    else 'active'
  end
$fn$;

create or replace function public.admin_list_accounts(
  p_search text default null,
  p_plan text default null,
  p_source text default null,
  p_status text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
  v_unfiltered boolean;
begin
  perform public.admin_require('support');
  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(left(v_search, 100), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  -- Without plan/source/status filters, paginate first and only enrich the
  -- page (the entitlement merge per row is the expensive part).
  v_unfiltered := p_plan is null and p_source is null and p_status is null;
  with base_all as (
    select p.id, p.full_name, u.email, p.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where v_pattern is null
       or p.full_name ilike v_pattern
       or u.email ilike v_pattern
       or exists (select 1 from public.venues v where v.owner_id = p.id and v.name ilike v_pattern)
  ),
  base as (
    select * from base_all
    where not v_unfiltered
    union all
    select * from (select * from base_all where v_unfiltered
                   order by created_at desc, id limit v_limit offset v_offset) q
  ),
  enriched as (
    select b.*,
      ent.plan as plan,
      (ent.subscription).price_id as price_id,
      (ent.subscription).status as sub_status,
      public.active_manual_entitlement(b.id) as manual,
      public.admin_account_status(b.id) as status
    from base b
    left join lateral public.billing_entitlement_row(b.id) ent on true
  ),
  filtered as (
    select e.*,
      case when (e.manual).id is not null then 'manual'
           when e.sub_status in ('active', 'trialing', 'past_due') and coalesce(e.plan, 'free') <> 'free' then 'paddle'
           else 'free' end as source
    from enriched e
    where (p_plan is null or coalesce(e.plan, 'free') = p_plan)
      and (p_status is null or e.status = p_status)
  ),
  sourced as (
    select * from filtered f where p_source is null or f.source = p_source
  ),
  page as (
    select * from sourced
    order by created_at desc, id
    limit v_limit offset case when v_unfiltered then 0 else v_offset end
  )
  select jsonb_build_object(
    'total', case when v_unfiltered then (select count(*) from base_all) else (select count(*) from sourced) end,
    'venues_total', (select count(*) from public.venues),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', pg.id,
      'name', nullif(btrim(pg.full_name), ''),
      'email', pg.email,
      'venue', public.admin_account_venue_label(pg.id),
      'plan', coalesce(pg.plan, 'free'),
      'source', pg.source,
      'price_id', pg.price_id,
      'status', pg.status,
      'created_at', pg.created_at,
      'last_sign_in_at', pg.last_sign_in_at
    ) order by pg.created_at desc, pg.id) from page pg), '[]'::jsonb)
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_account_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_role text := public.admin_require('support');
  v_workspace uuid;
  v_ent record;
  v_manual public.manual_entitlements;
  v_result jsonb;
begin
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    return null;
  end if;
  select wm.workspace_id into v_workspace from public.workspace_members wm
  where wm.user_id = p_user_id and wm.role = 'owner' order by wm.created_at, wm.workspace_id limit 1;
  select * into v_ent from public.billing_entitlement_row(p_user_id);
  v_manual := public.active_manual_entitlement(p_user_id);

  select jsonb_build_object(
    'role', v_role,
    'user_id', p.id,
    'name', nullif(btrim(p.full_name), ''),
    'email', u.email,
    'created_at', p.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'confirmation_sent_at', u.confirmation_sent_at,
    'providers', (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = p.id),
    'venue', public.admin_account_venue_label(p.id),
    'members', (select count(*) from public.workspace_members wm where wm.workspace_id = v_workspace),
    'plan', coalesce(v_ent.plan, 'free'),
    'member_limit', public.plan_member_limit(coalesce(v_ent.plan, 'free')),
    'status', public.admin_account_status(p.id),
    'manual', case when v_manual.id is null then null else jsonb_build_object(
      'plan', v_manual.plan, 'starts_at', v_manual.starts_at, 'ends_at', v_manual.ends_at) end,
    'manual_last_expired', (select jsonb_build_object('plan', m.plan, 'ends_at', m.ends_at)
      from public.manual_entitlements m where m.user_id = p.id and m.revoked_at is null and m.ends_at <= now()
      order by m.ends_at desc limit 1),
    'subscription', (select jsonb_build_object('plan', s.plan_key, 'status', s.status, 'price_id', s.price_id,
        'current_period_end', s.current_period_end, 'since', coalesce(s.paddle_event_at, s.updated_at),
        'cancel_at_period_end', s.cancel_at_period_end)
      from public.subscriptions s where s.user_id = p.id
      order by (s.status in ('active', 'trialing', 'past_due')) desc, s.updated_at desc limit 1),
    'suspension', (select jsonb_build_object('reason', s.reason, 'at', s.suspended_at)
      from public.account_suspensions s where s.user_id = p.id and s.lifted_at is null),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'author', n.author_name,
        'at', n.created_at) order by n.created_at desc), '[]'::jsonb)
      from public.admin_notes n where n.account_user_id = p.id),
    'is_admin', exists (select 1 from public.app_admins a where a.user_id = p.id)
  ) into v_result
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = p_user_id;
  return v_result;
end
$fn$;

create or replace function public.admin_list_audit(
  p_search text default null,
  p_actor uuid default null,
  p_action text default null,
  p_days integer default 30,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 3660);
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 5000);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
  v_result jsonb;
begin
  perform public.admin_require('support');
  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(left(v_search, 100), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  with f as (
    select * from public.admin_audit_log l
    where l.occurred_at >= now() - make_interval(days => v_days)
      and (p_actor is null or l.actor_id = p_actor)
      and (v_action is null or l.action like replace(replace(v_action, '%', ''), '_', '\_') || '%')
      and (v_pattern is null or l.summary ilike v_pattern or l.reason ilike v_pattern
           or coalesce(l.target_label, '') ilike v_pattern or l.actor_name ilike v_pattern)
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'at', x.occurred_at, 'actor_id', x.actor_id, 'actor', x.actor_name, 'actor_role', x.actor_role,
      'action', x.action, 'summary', x.summary, 'target_id', x.target_id, 'reason', x.reason,
      'ip', host(x.ip), 'dangerous', x.dangerous) order by x.occurred_at desc, x.id desc)
      from (select * from f order by occurred_at desc, id desc limit v_limit offset v_offset) x), '[]'::jsonb),
    'actors', (select coalesce(jsonb_agg(distinct jsonb_build_object('id', l.actor_id, 'name', l.actor_name)), '[]'::jsonb)
      from public.admin_audit_log l where l.actor_id is not null)
  ) into v_result;
  return v_result;
end
$fn$;

create or replace function public.admin_list_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  return jsonb_build_object(
    'me', auth.uid(),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', a.user_id, 'role', a.role, 'name', public.admin_actor_name(a.user_id), 'email', u.email,
      'last_sign_in_at', u.last_sign_in_at,
      'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id
                     and f.factor_type = 'totp' and f.status = 'verified'),
      'last_ip', (select host(l.ip) from public.admin_audit_log l where l.actor_id = a.user_id and l.ip is not null
                  order by l.occurred_at desc limit 1)
    ) order by public.app_admin_rank(a.role) desc, a.created_at), '[]'::jsonb)
    from public.app_admins a join auth.users u on u.id = a.user_id),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'email', i.email, 'role', i.role, 'created_at', i.created_at, 'expires_at', i.expires_at)
      order by i.created_at desc), '[]'::jsonb)
    from public.admin_invites i where i.accepted_at is null and i.revoked_at is null and i.expires_at > now())
  );
end
$fn$;

-- ---------------------------------------------------------------------
-- Mutations
-- ---------------------------------------------------------------------
create or replace function public.admin_set_access(
  p_key text,
  p_enabled boolean,
  p_reason text,
  p_hours integer default null,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_dangerous boolean := not coalesce(p_enabled, true);
  v_action text;
  v_summary text;
  v_resume timestamptz;
begin
  if p_key not in ('login', 'signup', 'confirmation') or p_enabled is null then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  perform public.admin_require('owner', v_dangerous);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_key = 'login' then
    update public.app_settings set login_enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id;
    v_action := case when p_enabled then 'settings.login_on' else 'settings.login_off' end;
    v_summary := case when p_enabled then 'Uključio prijavu' else 'Isključio prijavu' end;
  elsif p_key = 'signup' then
    update public.app_settings set signup_enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id;
    v_action := case when p_enabled then 'settings.signup_on' else 'settings.signup_off' end;
    v_summary := case when p_enabled then 'Uključio registraciju' else 'Isključio registraciju' end;
  else
    if not p_enabled then
      if p_hours is null or p_hours not in (1, 6, 24) then
        raise exception 'ADMIN_INVALID_DURATION' using errcode = '22023';
      end if;
      v_resume := now() + make_interval(hours => p_hours);
    end if;
    update public.app_settings
    set email_confirmation_required = p_enabled,
        email_confirmation_resume_at = v_resume,
        updated_at = now(), updated_by = auth.uid()
    where id;
    v_action := case when p_enabled then 'settings.confirmation_on' else 'settings.confirmation_off' end;
    v_summary := case when p_enabled then 'Uključio potvrdu emaila'
      else 'Privremeno isključio potvrdu emaila (' || p_hours || ' h)' end;
  end if;
  perform public.admin_audit_write(v_action, v_summary, p_reason, 'settings', p_key, null,
    p_ip, p_user_agent, jsonb_build_object('enabled', p_enabled, 'hours', p_hours), v_dangerous);
  return public.app_public_settings();
end
$fn$;

create or replace function public.admin_set_maintenance(
  p_enabled boolean,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_auto timestamptz;
begin
  if p_enabled is null then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  perform public.admin_require('owner', p_enabled);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select s.maintenance_auto_off_at into v_auto from public.app_settings s where s.id;
  if p_enabled and (v_auto is null or v_auto <= now()) then
    raise exception 'ADMIN_AUTO_OFF_REQUIRED' using errcode = '22023';
  end if;
  update public.app_settings
  set maintenance_enabled = p_enabled,
      maintenance_last_on_at = case when p_enabled then now() else maintenance_last_on_at end,
      maintenance_last_off_at = case when p_enabled then maintenance_last_off_at else now() end,
      maintenance_last_by = public.admin_actor_name(auth.uid()),
      updated_at = now(), updated_by = auth.uid()
  where id;
  perform public.admin_audit_write(
    case when p_enabled then 'settings.maintenance_on' else 'settings.maintenance_off' end,
    case when p_enabled then 'Uključio održavanje (auto-isključenje ' ||
      to_char(v_auto at time zone 'Europe/Belgrade', 'HH24:MI') || ')' else 'Isključio održavanje' end,
    p_reason, 'settings', 'maintenance', null, p_ip, p_user_agent,
    jsonb_build_object('enabled', p_enabled, 'auto_off_at', v_auto), p_enabled);
  return public.app_public_settings();
end
$fn$;

create or replace function public.admin_save_maintenance_message(
  p_title text,
  p_message text,
  p_eta timestamptz,
  p_auto_off_at timestamptz,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  if char_length(coalesce(p_title, '')) > 80 or char_length(coalesce(p_message, '')) > 240 then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if p_auto_off_at is not null and p_auto_off_at <= now() then
    raise exception 'ADMIN_AUTO_OFF_PAST' using errcode = '22023';
  end if;
  update public.app_settings
  set maintenance_title = btrim(coalesce(p_title, '')),
      maintenance_message = btrim(coalesce(p_message, '')),
      maintenance_eta = p_eta,
      maintenance_auto_off_at = p_auto_off_at,
      updated_at = now(), updated_by = auth.uid()
  where id;
  perform public.admin_audit_write('settings.maintenance_message', 'Sačuvao poruku održavanja', p_reason,
    'settings', 'maintenance', null, p_ip, p_user_agent,
    jsonb_build_object('eta', p_eta, 'auto_off_at', p_auto_off_at), false);
end
$fn$;

create or replace function public.admin_save_banner(
  p_id uuid,
  p_body text,
  p_kind text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_plans text[],
  p_link text,
  p_schedule boolean,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_status text := case when coalesce(p_schedule, false) then 'scheduled' else 'draft' end;
begin
  perform public.admin_require('owner');
  if p_id is null then
    insert into public.admin_banners (body, kind, starts_at, ends_at, target_plans, link_url, status, created_by)
    values (btrim(p_body), p_kind, p_starts_at, p_ends_at, p_plans, nullif(btrim(coalesce(p_link, '')), ''), v_status, auth.uid())
    returning id into v_id;
  else
    update public.admin_banners
    set body = btrim(p_body), kind = p_kind, starts_at = p_starts_at, ends_at = p_ends_at,
        target_plans = p_plans, link_url = nullif(btrim(coalesce(p_link, '')), ''), status = v_status,
        updated_at = now()
    where id = p_id and status <> 'ended'
    returning id into v_id;
    if v_id is null then
      raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
    end if;
  end if;
  perform public.admin_audit_write(
    case when v_status = 'scheduled' then 'banner.schedule' else 'banner.draft' end,
    case when v_status = 'scheduled' then 'Zakazao baner · ' else 'Sačuvao nacrt banera · ' end || left(btrim(p_body), 60),
    p_reason, 'banner', v_id::text, left(btrim(p_body), 60), p_ip, p_user_agent,
    jsonb_build_object('plans', p_plans, 'starts_at', p_starts_at, 'ends_at', p_ends_at), false);
  return v_id;
end
$fn$;

create or replace function public.admin_end_banner(
  p_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_body text;
begin
  perform public.admin_require('owner');
  update public.admin_banners set status = 'ended', updated_at = now()
  where id = p_id and status <> 'ended' returning body into v_body;
  if v_body is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write('banner.end', 'Završio baner · ' || left(v_body, 60), p_reason,
    'banner', p_id::text, left(v_body, 60), p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

create or replace function public.admin_list_banners()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  return jsonb_build_object(
    'banners', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'body', b.body, 'kind', b.kind, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
      'plans', b.target_plans, 'link', b.link_url, 'status', b.status) order by b.starts_at), '[]'::jsonb)
      from public.admin_banners b where b.status <> 'ended' and b.ends_at > now()),
    'audience', (
      select coalesce(jsonb_object_agg(x.plan, x.n), '{}'::jsonb)
      from (select coalesce(e.plan, 'free') as plan, count(*) as n
            from public.profiles p left join lateral public.billing_entitlement_row(p.id) e on true
            group by 1) x)
  );
end
$fn$;

create or replace function public.admin_add_note(
  p_user_id uuid,
  p_body text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  perform public.admin_require('support');
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  insert into public.admin_notes (account_user_id, body, author_id, author_name)
  values (p_user_id, btrim(p_body), auth.uid(), public.admin_actor_name(auth.uid()))
  returning id into v_id;
  perform public.admin_audit_write('user.note', 'Dodao internu belešku · ' || public.admin_actor_name(p_user_id),
    'Interna beleška', 'user', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('note_id', v_id), false);
  return v_id;
end
$fn$;

-- Suspension: owner and support (binding). Returns the user ids the server
-- must ban in Supabase Auth (admins are never banned through this path).
create or replace function public.admin_suspend_account(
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
  v_label text;
begin
  perform public.admin_require('support', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_SUSPEND' using errcode = '42501';
  end if;
  if exists (select 1 from public.app_admins a where a.user_id = p_user_id) then
    raise exception 'ADMIN_TARGET_IS_ADMIN' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct mem.user_id), '{}') into v_members
  from public.workspace_members own
  join public.workspace_members mem on mem.workspace_id = own.workspace_id
  where own.user_id = p_user_id and own.role = 'owner'
    and not exists (select 1 from public.app_admins a where a.user_id = mem.user_id);
  v_members := array(select distinct x from unnest(v_members || p_user_id) x);
  insert into public.account_suspensions (user_id, reason, member_ids, suspended_by)
  values (p_user_id, btrim(p_reason), v_members, auth.uid());
  -- Revoke refresh tokens / sessions where the platform allows it; the Auth
  -- ban and the access-token hook enforce the rest.
  begin
    delete from auth.sessions where user_id = any (v_members);
  exception when insufficient_privilege or undefined_table then
    null;
  end;
  v_label := coalesce(public.admin_account_venue_label(p_user_id), public.admin_actor_name(p_user_id));
  perform public.admin_audit_write('user.suspend', 'Suspendovao nalog · ' || public.admin_actor_name(p_user_id),
    p_reason, 'user', p_user_id::text, v_label, p_ip, p_user_agent,
    jsonb_build_object('members', cardinality(v_members)), true);
  return v_members;
end
$fn$;

-- Unsuspend (§18 default, needs confirmation): owner and support, reason + audit.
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

-- Manual plan (binding precedence). 'free' revokes the active grant (§18 default).
create or replace function public.admin_grant_manual(
  p_user_id uuid,
  p_plan text,
  p_ends_at timestamptz,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_label text;
  v_plan_name text;
begin
  perform public.admin_require('support', true);
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if p_plan not in ('free', 'starter', 'pro', 'team', 'business') then
    raise exception 'ADMIN_INVALID_INPUT' using errcode = '22023';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'ADMIN_INVALID_DURATION' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_label := public.admin_actor_name(p_user_id);
  perform pg_advisory_xact_lock(hashtext('manual_entitlements:' || p_user_id::text));
  -- Close the current and any future grant; history stays.
  update public.manual_entitlements
  set revoked_at = now(), revoked_by = auth.uid(),
      revoke_reason = case when p_plan = 'free' then btrim(p_reason) else 'Zamenjen novim ručnim paketom' end
  where user_id = p_user_id and revoked_at is null and (ends_at is null or ends_at > now());

  if p_plan = 'free' then
    perform public.admin_audit_write('user.manual_revoke', 'Ukinuo ručni paket · ' || v_label, p_reason,
      'user', p_user_id::text, v_label, p_ip, p_user_agent, '{}'::jsonb, false);
    return null;
  end if;

  insert into public.manual_entitlements (user_id, plan, starts_at, ends_at, reason, granted_by, source)
  values (p_user_id, p_plan, now(), p_ends_at, btrim(p_reason), auth.uid(), 'admin')
  returning id into v_id;
  v_plan_name := initcap(p_plan);
  perform public.admin_audit_write('user.manual_grant',
    'Dodelio ' || v_plan_name || ' (ručno) · ' || v_label, p_reason, 'user', p_user_id::text, v_label,
    p_ip, p_user_agent, jsonb_build_object('plan', p_plan, 'ends_at', p_ends_at, 'grant_id', v_id), false);
  return v_id;
end
$fn$;

create or replace function public.admin_create_invite(
  p_email text,
  p_role text,
  p_token_hash text,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  perform public.admin_require('owner', true);
  if p_role not in ('support', 'reader') then
    raise exception 'ADMIN_INVALID_ROLE' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  if exists (select 1 from public.app_admins a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'ADMIN_ALREADY_ADMIN' using errcode = '23505';
  end if;
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where email = v_email and accepted_at is null and revoked_at is null;
  insert into public.admin_invites (email, role, token_hash, expires_at, invited_by)
  values (v_email, p_role, p_token_hash, now() + interval '7 days', auth.uid())
  returning id into v_id;
  perform public.admin_audit_write('admin.invite', 'Pozvao admina · ' || v_email, p_reason, 'admin_invite',
    v_id::text, v_email, p_ip, p_user_agent, jsonb_build_object('role', p_role), true);
  return v_id;
end
$fn$;

create or replace function public.admin_revoke_invite(
  p_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email text;
begin
  perform public.admin_require('owner');
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where id = p_id and accepted_at is null and revoked_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.admin_audit_write('admin.invite_revoke', 'Povukao poziv · ' || v_email, p_reason,
    'admin_invite', p_id::text, v_email, p_ip, p_user_agent, '{}'::jsonb, false);
end
$fn$;

-- Accept an invite for yourself. Requires the signed-in email to match.
create or replace function public.admin_accept_invite(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_inv public.admin_invites;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'ADMIN_UNAUTHORIZED' using errcode = '42501';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  -- L1: only a confirmed e-mail may accept (the invite is bound to the address).
  select lower(u.email) into v_email from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  select * into v_inv from public.admin_invites i
  where i.token_hash = p_token_hash and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  for update;
  if v_inv.id is null or v_inv.email <> v_email then
    raise exception 'ADMIN_INVITE_INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from public.app_admins a where a.user_id = auth.uid()) then
    raise exception 'ADMIN_ALREADY_ADMIN' using errcode = '23505';
  end if;
  insert into public.app_admins (user_id, role, created_by) values (auth.uid(), v_inv.role, v_inv.invited_by);
  update public.admin_invites set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  perform public.admin_audit_write('admin.invite_accept', 'Prihvatio poziv za admina', 'Prihvaćen poziv',
    'admin', auth.uid()::text, v_email, null, null, jsonb_build_object('role', v_inv.role), false);
  return v_inv.role;
end
$fn$;

create or replace function public.admin_set_role(
  p_user_id uuid,
  p_role text,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_old text;
  v_revoked integer := 0;
begin
  perform public.admin_require('owner', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_ROLE_CHANGE' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'support', 'reader') then
    raise exception 'ADMIN_INVALID_ROLE' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  select role into v_old from public.app_admins where user_id = p_user_id for update;
  if v_old is null then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_old = p_role then
    return;
  end if;
  update public.app_admins set role = p_role where user_id = p_user_id;
  -- L2: only owners invite; a demoted owner's pending invites are revoked.
  if p_role <> 'owner' then
    update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
    where invited_by = p_user_id and accepted_at is null and revoked_at is null;
    get diagnostics v_revoked = row_count;
  end if;
  perform public.admin_audit_write('admin.role', 'Dodelio ulogu ' ||
      case p_role when 'owner' then 'Vlasnik' when 'support' then 'Podrška' else 'Čitalac' end ||
      ' · ' || public.admin_actor_name(p_user_id),
    p_reason, 'admin', p_user_id::text, public.admin_actor_name(p_user_id), p_ip, p_user_agent,
    jsonb_build_object('from', v_old, 'to', p_role, 'revoked_invites', v_revoked), true);
end
$fn$;

create or replace function public.admin_remove(
  p_user_id uuid,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_name text := public.admin_actor_name(p_user_id);
  v_revoked integer := 0;
begin
  perform public.admin_require('owner', true);
  if p_user_id = auth.uid() then
    raise exception 'ADMIN_SELF_ROLE_CHANGE' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'ADMIN_REASON_REQUIRED' using errcode = '22023';
  end if;
  delete from public.app_admins where user_id = p_user_id;
  if not found then
    raise exception 'ADMIN_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- L2: invites created by a removed admin die with their access.
  update public.admin_invites set revoked_at = now(), revoked_by = auth.uid()
  where invited_by = p_user_id and accepted_at is null and revoked_at is null;
  get diagnostics v_revoked = row_count;
  perform public.admin_audit_write('admin.remove', 'Uklonio pristup · ' || v_name, p_reason, 'admin',
    p_user_id::text, v_name, p_ip, p_user_agent, jsonb_build_object('revoked_invites', v_revoked), true);
end
$fn$;

-- ---------------------------------------------------------------------
-- Grants: callable RPCs to authenticated only; internals to nobody.
-- ---------------------------------------------------------------------
revoke all on function public.admin_account_venue_label(uuid) from public, anon, authenticated;
revoke all on function public.admin_active_venue_count(timestamptz) from public, anon, authenticated;
revoke all on function public.admin_account_status(uuid) from public, anon, authenticated;
do $grants$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_me()',
    'public.admin_overview()',
    'public.admin_paketi()',
    'public.admin_list_accounts(text, text, text, text, integer, integer)',
    'public.admin_account_detail(uuid)',
    'public.admin_list_audit(text, uuid, text, integer, integer, integer)',
    'public.admin_list_admins()',
    'public.admin_set_access(text, boolean, text, integer, text, text)',
    'public.admin_set_maintenance(boolean, text, text, text)',
    'public.admin_save_maintenance_message(text, text, timestamptz, timestamptz, text, text, text)',
    'public.admin_save_banner(uuid, text, text, timestamptz, timestamptz, text[], text, boolean, text, text, text)',
    'public.admin_end_banner(uuid, text, text, text)',
    'public.admin_list_banners()',
    'public.admin_add_note(uuid, text, text, text)',
    'public.admin_suspend_account(uuid, text, text, text)',
    'public.admin_lift_suspension(uuid, text, text, text)',
    'public.admin_grant_manual(uuid, text, timestamptz, text, text, text)',
    'public.admin_create_invite(text, text, text, text, text, text)',
    'public.admin_revoke_invite(uuid, text, text, text)',
    'public.admin_accept_invite(text)',
    'public.admin_set_role(uuid, text, text, text, text)',
    'public.admin_remove(uuid, text, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$grants$;

-- ---------------------------------------------------------------------
-- L4 (security review): Supabase default privileges give service_role
-- EXECUTE on every new function and ALL on every new table. The admin panel
-- never needs service_role for these (the app's service-role client only
-- calls the Auth admin API), so internals and admin RPCs are revoked from it
-- and direct writes incl. TRUNCATE (which bypasses row triggers) are revoked
-- on admin tables.
-- Kept: app_public_settings() (anon-safe flags) and billing_entitlement_row()
-- (billing paths). Hooks keep only supabase_auth_admin.
-- ---------------------------------------------------------------------
do $service_role_hygiene$
declare
  f regprocedure;
  t text;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (
        p.proname like 'admin\_%'
        or p.proname in (
          'app_admin_rank', 'app_admin_role', 'is_app_admin', 'is_app_admin_role',
          'app_admins_guard', 'app_settings_repair', 'app_request_gate',
          'is_user_suspended', 'dismiss_admin_banner',
          'active_manual_entitlement', 'manual_entitlements_no_overlap',
          'auth_hook_before_user_created', 'auth_hook_custom_access_token'
        )
      )
  loop
    execute format('revoke execute on function %s from service_role', f);
  end loop;
  foreach t in array array[
    'app_admins', 'admin_invites', 'admin_audit_log', 'app_settings', 'admin_notes',
    'account_suspensions', 'admin_banners', 'admin_banner_dismissals', 'manual_entitlements'
  ] loop
    -- Writes go only through the audited definer RPCs (or the SQL editor as postgres).
    execute format('revoke insert, update, delete, truncate, references, trigger on table public.%I from service_role', t);
  end loop;
  -- Only the definer audit writer uses this sequence.
  revoke all on sequence public.admin_audit_log_id_seq from public, anon, authenticated, service_role;
end
$service_role_hygiene$;

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261227120300_admin_panel_rpcs.sql

-- BEGIN MIGRATION: 20261228120000_cook_price_isolation.sql
-- Redesign PR 2: price isolation for cooks (chef-only SELECT on money tables, cook RPCs, definer audit).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Redesign PR 2 — price isolation for cooks (decision 3, prompt §6.3).
-- Permissions only, no data changes. Re-runnable.
--
-- 1. SELECT on money-bearing tables is raised from cook to chef.
--    Cook keeps SELECT on stock_levels, suppliers, venues (no money).
-- 2. Cook RPCs (definer, search_path '', is_member(…, 'cook')) return
--    recipes / ingredients / shortages WITHOUT any price or cost column.
-- 3. Audit: definer functions that accepted cook and read or return
--    cost data are raised to chef (apply_pos_import, undo_pos_import,
--    normativ_sales, refresh_recipe_cost_snapshot).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SELECT policies → chef (+ existing feature conditions unchanged)
-- ---------------------------------------------------------------------
drop policy if exists recipes_select_member on public.recipes;
drop policy if exists recipes_select_chef on public.recipes;
create policy recipes_select_chef on public.recipes
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists recipe_items_select_member on public.recipe_items;
drop policy if exists recipe_items_select_chef on public.recipe_items;
create policy recipe_items_select_chef on public.recipe_items
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists ingredients_select_member on public.ingredients;
drop policy if exists ingredients_select_chef on public.ingredients;
create policy ingredients_select_chef on public.ingredients
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists ingredient_price_history_select_member on public.ingredient_price_history;
drop policy if exists ingredient_price_history_select_chef on public.ingredient_price_history;
create policy ingredient_price_history_select_chef on public.ingredient_price_history
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and public.workspace_has_feature(workspace_id, 'priceHistory')
  );

drop policy if exists recipe_cost_snapshot_select_member on public.recipe_cost_snapshot;
drop policy if exists recipe_cost_snapshot_select_chef on public.recipe_cost_snapshot;
create policy recipe_cost_snapshot_select_chef on public.recipe_cost_snapshot
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists recipe_sales_select_member on public.recipe_sales;
drop policy if exists recipe_sales_select_chef on public.recipe_sales;
create policy recipe_sales_select_chef on public.recipe_sales
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and (
      public.workspace_has_feature(workspace_id, 'pos_import')
      or public.workspace_has_feature(workspace_id, 'accounting_norms')
    )
  );

drop policy if exists stock_moves_select_member on public.stock_moves;
drop policy if exists stock_moves_select_chef on public.stock_moves;
create policy stock_moves_select_chef on public.stock_moves
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists stock_movements_select_cook on public.stock_movements;
drop policy if exists stock_movements_select_chef on public.stock_movements;
create policy stock_movements_select_chef on public.stock_movements
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

drop policy if exists alerts_select_member on public.alerts;
drop policy if exists alerts_select_chef on public.alerts;
create policy alerts_select_chef on public.alerts
  for select to authenticated
  using (public.is_member(workspace_id, 'chef'));

-- waste_entries stores unit_cost_snapshot / cost_rsd.
drop policy if exists waste_entries_select_member on public.waste_entries;
drop policy if exists waste_entries_select_chef on public.waste_entries;
create policy waste_entries_select_chef on public.waste_entries
  for select to authenticated
  using (
    public.is_member(workspace_id, 'chef')
    and public.workspace_has_feature(workspace_id, 'waste_log')
  );

-- ---------------------------------------------------------------------
-- 2. Cook RPCs — no money columns, ever.
-- ---------------------------------------------------------------------

-- Allergen codes of one recipe (respects the 'allergens' plan feature, as
-- the ingredient_allergens SELECT policy does). Internal helper.
create or replace function public.cook_recipe_allergen_codes(p_workspace_id uuid, p_recipe_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when public.workspace_has_feature(p_workspace_id, 'allergens') then
      coalesce((
        select array_agg(distinct ia.allergen_code order by ia.allergen_code)
        from public.recipe_items ri
        join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
        where ri.recipe_id = p_recipe_id
      ), '{}'::text[])
    else '{}'::text[]
  end
$fn$;

create or replace function public.cook_recipes(p_workspace_id uuid)
returns table (
  id uuid,
  name text,
  portions numeric,
  ingredient_count integer,
  allergens text[],
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
begin
  if auth.uid() is null or p_workspace_id is null
     or not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.name,
    r.portions::numeric,
    (select count(*)::integer from public.recipe_items ri where ri.recipe_id = r.id),
    public.cook_recipe_allergen_codes(r.workspace_id, r.id),
    r.updated_at
  from public.recipes r
  where r.workspace_id = p_workspace_id
  order by lower(r.name), r.id;
end;
$fn$;

create or replace function public.cook_recipe_detail(p_recipe_id uuid)
returns table (
  id uuid,
  name text,
  description text,
  portions numeric,
  updated_at timestamptz,
  allergens text[],
  items jsonb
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
  if auth.uid() is null or p_recipe_id is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select r.workspace_id into v_workspace
  from public.recipes r
  where r.id = p_recipe_id;

  -- Same error for "missing" and "not yours": no existence oracle.
  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.name,
    r.description,
    r.portions::numeric,
    r.updated_at,
    public.cook_recipe_allergen_codes(r.workspace_id, r.id),
    coalesce((
      select jsonb_agg(
        jsonb_build_object('name', i.name, 'qty', ri.quantity, 'unit', i.unit)
        order by ri.created_at, i.name
      )
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = r.id
    ), '[]'::jsonb)
  from public.recipes r
  where r.id = p_recipe_id;
end;
$fn$;

create or replace function public.cook_ingredient_options(p_workspace_id uuid)
returns table (id uuid, name text, unit text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
begin
  if auth.uid() is null or p_workspace_id is null
     or not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
  select i.id, i.name, i.unit
  from public.ingredients i
  where i.workspace_id = p_workspace_id
  order by lower(i.name), i.id;
end;
$fn$;

-- "Fali za danas": items out of stock (nestalo) or below minimum (nisko).
-- PR 4 replaces this to add pending stock_requests rows (status 'zahtev').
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
  select
    s.ingredient_id,
    i.name,
    i.unit,
    s.qty::numeric,
    s.min_qty::numeric,
    case when s.qty <= 0 then 'nestalo' else 'nisko' end
  from public.stock_levels s
  join public.ingredients i on i.id = s.ingredient_id
  where s.venue_id = p_venue_id
    and (s.qty <= 0 or (s.min_qty > 0 and s.qty < s.min_qty))
  order by (s.qty <= 0) desc, lower(i.name);
end;
$fn$;

revoke all on function public.cook_recipe_allergen_codes(uuid, uuid) from public, anon, authenticated;
do $cook_grants$
declare
  f text;
begin
  foreach f in array array[
    'public.cook_recipes(uuid)',
    'public.cook_recipe_detail(uuid)',
    'public.cook_ingredient_options(uuid)',
    'public.cook_shortages(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$cook_grants$;

-- ---------------------------------------------------------------------
-- 3. Audit of existing definer functions that accepted cook (§6.3 step 4)
--    Bodies are unchanged except the role check (cook → chef).
-- ---------------------------------------------------------------------
-- apply_pos_import: was is_member(..., 'cook') in 20261221120000_pos_import.sql; returns cost/price data -> chef.
create or replace function public.apply_pos_import(
  p_venue_id uuid,
  p_sale_date date,
  p_file_name text,
  p_file_sha256 text,
  p_lines jsonb,
  p_remember jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_sale_id uuid := gen_random_uuid();
  v_import_id uuid := gen_random_uuid();
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_line jsonb;
  v_pos_name text;
  v_recipe_id uuid;
  v_portions numeric;
  v_norm text;
  v_recipe record;
  v_item record;
  v_level record;
  v_deduct numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_unit_cost numeric;
  v_line_count integer := 0;
  v_portion_total numeric := 0;
  v_remember jsonb;
  v_action text;
  v_existing_sha uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null then
    raise exception 'VENUE_REQUIRED' using errcode = '22023';
  end if;

  if p_sale_date is null then
    raise exception 'SALE_DATE_REQUIRED' using errcode = '22023';
  end if;

  if p_file_name is null or length(trim(p_file_name)) = 0 or length(trim(p_file_name)) > 260 then
    raise exception 'INVALID_FILE_NAME' using errcode = '22023';
  end if;

  if p_file_sha256 is null or p_file_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_FILE_SHA' using errcode = '22023';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'INVALID_LINES' using errcode = '22023';
  end if;

  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 500 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  if p_remember is not null and jsonb_typeof(p_remember) <> 'array' then
    raise exception 'INVALID_REMEMBER' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  -- Reject any prior import of the same file (applied or undone).
  select pi.id into v_existing_sha
  from public.pos_imports pi
  where pi.venue_id = p_venue_id
    and pi.file_sha256 = p_file_sha256
  limit 1;

  if v_existing_sha is not null then
    raise exception 'DUPLICATE_IMPORT' using errcode = 'P0001';
  end if;

  -- Aggregate portions by recipe on the server (never trust client ingredient qty).
  create temporary table if not exists tmp_pos_recipe_portions (
    recipe_id uuid primary key,
    portions numeric(14, 4) not null,
    price numeric(14, 2) not null default 0
  ) on commit drop;

  create temporary table if not exists tmp_pos_sale_lines (
    pos_name text not null,
    recipe_id uuid not null,
    portions numeric(14, 4) not null
  ) on commit drop;

  create temporary table if not exists tmp_pos_deductions (
    ingredient_id uuid primary key,
    qty numeric(14, 4) not null,
    unit_cost numeric(14, 4) not null default 0
  ) on commit drop;

  truncate tmp_pos_recipe_portions;
  truncate tmp_pos_sale_lines;
  truncate tmp_pos_deductions;

  for v_line in
    select value from jsonb_array_elements(p_lines)
  loop
    v_pos_name := nullif(trim(coalesce(v_line->>'pos_name', v_line->>'name', '')), '');
    begin
      v_recipe_id := nullif(v_line->>'recipe_id', '')::uuid;
    exception
      when others then
        raise exception 'INVALID_RECIPE_ID' using errcode = '22023';
    end;

    begin
      v_portions := coalesce(
        nullif(v_line->>'portions', '')::numeric,
        nullif(v_line->>'quantity', '')::numeric
      );
    exception
      when others then
        raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end;

    if v_pos_name is null or length(v_pos_name) > 200 then
      raise exception 'INVALID_POS_NAME' using errcode = '22023';
    end if;

    if v_recipe_id is null then
      raise exception 'RECIPE_REQUIRED' using errcode = '22023';
    end if;

    if v_portions is null
       or v_portions <= 0
       or v_portions > 1000000
       or round(v_portions, 4) <> v_portions then
      raise exception 'INVALID_PORTIONS' using errcode = '22023';
    end if;

    select r.id, r.name, r.selling_price, r.workspace_id, r.venue_id
      into v_recipe
    from public.recipes r
    where r.id = v_recipe_id
      and r.venue_id = p_venue_id
      and r.workspace_id = v_workspace;

    if not found then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    insert into tmp_pos_sale_lines (pos_name, recipe_id, portions)
    values (v_pos_name, v_recipe_id, v_portions);

    insert into tmp_pos_recipe_portions (recipe_id, portions, price)
    values (v_recipe_id, v_portions, coalesce(v_recipe.selling_price, 0))
    on conflict (recipe_id) do update
      set portions = tmp_pos_recipe_portions.portions + excluded.portions;

    v_line_count := v_line_count + 1;
    v_portion_total := v_portion_total + v_portions;
  end loop;

  if v_line_count = 0 then
    raise exception 'INVALID_LINE_COUNT' using errcode = '22023';
  end if;

  -- Build ingredient deductions from recipe_items only.
  for v_recipe in
    select recipe_id, portions from tmp_pos_recipe_portions
  loop
    for v_item in
      select ri.ingredient_id, ri.quantity, coalesce(i.price, 0) as unit_cost
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = v_recipe.recipe_id
        and i.venue_id = p_venue_id
        and i.workspace_id = v_workspace
    loop
      v_deduct := round(v_item.quantity * v_recipe.portions, 4);
      if v_deduct <= 0 then
        continue;
      end if;

      insert into tmp_pos_deductions (ingredient_id, qty, unit_cost)
      values (v_item.ingredient_id, v_deduct, v_item.unit_cost)
      on conflict (ingredient_id) do update
        set qty = round(tmp_pos_deductions.qty + excluded.qty, 4);
    end loop;
  end loop;

  -- Ensure + lock stock levels, then deduct (negative stock allowed).
  for v_item in
    select ingredient_id, qty, unit_cost
    from tmp_pos_deductions
    order by ingredient_id
  loop
    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      p_venue_id, v_workspace, v_item.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = p_venue_id
      and sl.ingredient_id = v_item.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    -- Roll used_today when the calendar day changed.
    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty - v_item.qty, 4);
    if p_sale_date = v_today then
      v_next_used := round(v_level.used_today + v_item.qty, 4);
    else
      v_next_used := v_level.used_today;
    end if;

    update public.stock_levels
    set
      qty = v_next_qty,
      used_today = v_next_used,
      used_on = v_today
    where id = v_level.id;

    insert into public.stock_moves (
      venue_id,
      workspace_id,
      ingredient_id,
      type,
      qty_delta,
      unit_cost,
      reason,
      note,
      sale_id,
      user_id,
      undone
    )
    values (
      p_venue_id,
      v_workspace,
      v_item.ingredient_id,
      'prodaja',
      -v_item.qty,
      v_item.unit_cost,
      'pos_import',
      left(trim(p_file_name), 200),
      v_sale_id,
      v_uid,
      false
    );
  end loop;

  insert into public.pos_imports (
    id,
    venue_id,
    workspace_id,
    sale_id,
    sale_date,
    file_name,
    file_sha256,
    status,
    line_count,
    portion_count,
    created_by
  )
  values (
    v_import_id,
    p_venue_id,
    v_workspace,
    v_sale_id,
    p_sale_date,
    trim(p_file_name),
    p_file_sha256,
    'applied',
    v_line_count,
    round(v_portion_total, 4),
    v_uid
  );

  insert into public.recipe_sales (
    venue_id,
    workspace_id,
    recipe_id,
    sale_id,
    import_id,
    sale_date,
    portions,
    price,
    pos_name,
    undone
  )
  select
    p_venue_id,
    v_workspace,
    sl.recipe_id,
    v_sale_id,
    v_import_id,
    p_sale_date,
    sl.portions,
    coalesce(rp.price, 0),
    sl.pos_name,
    false
  from tmp_pos_sale_lines sl
  join tmp_pos_recipe_portions rp on rp.recipe_id = sl.recipe_id;

  -- Remember mappings only for rows the client opted in.
  for v_remember in
    select value from jsonb_array_elements(coalesce(p_remember, '[]'::jsonb))
  loop
    v_pos_name := nullif(trim(coalesce(v_remember->>'pos_name', v_remember->>'name', '')), '');
    v_norm := public.normalize_pos_name(v_pos_name);
    if v_norm is null then
      continue;
    end if;

    v_action := coalesce(nullif(trim(v_remember->>'action'), ''), 'recipe');
    if v_action not in ('recipe', 'skip') then
      raise exception 'INVALID_REMEMBER_ACTION' using errcode = '22023';
    end if;

    v_recipe_id := null;
    if v_action = 'recipe' then
      begin
        v_recipe_id := nullif(v_remember->>'recipe_id', '')::uuid;
      exception
        when others then
          raise exception 'INVALID_REMEMBER_RECIPE' using errcode = '22023';
      end;
      if v_recipe_id is null then
        continue;
      end if;
      if not exists (
        select 1
        from public.recipes r
        where r.id = v_recipe_id
          and r.venue_id = p_venue_id
          and r.workspace_id = v_workspace
      ) then
        raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
      end if;
    end if;

    insert into public.pos_item_mappings (
      venue_id,
      workspace_id,
      pos_name,
      pos_name_norm,
      action,
      recipe_id
    )
    values (
      p_venue_id,
      v_workspace,
      left(v_pos_name, 200),
      v_norm,
      v_action,
      v_recipe_id
    )
    on conflict (venue_id, pos_name_norm) do update
      set
        pos_name = excluded.pos_name,
        action = excluded.action,
        recipe_id = excluded.recipe_id,
        updated_at = now();
  end loop;

  return jsonb_build_object(
    'import_id', v_import_id,
    'sale_id', v_sale_id,
    'line_count', v_line_count,
    'portion_count', round(v_portion_total, 4)
  );
end;
$$;

-- undo_pos_import: was is_member(..., 'cook') in 20261221120000_pos_import.sql; returns cost/price data -> chef.
create or replace function public.undo_pos_import(p_import_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_import public.pos_imports%rowtype;
  v_move record;
  v_level record;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_restore numeric;
  v_next_qty numeric;
  v_next_used numeric;
  v_move_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_import_id is null then
    raise exception 'IMPORT_REQUIRED' using errcode = '22023';
  end if;

  select * into v_import
  from public.pos_imports pi
  where pi.id = p_import_id
  for update;

  if not found then
    raise exception 'IMPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_import.workspace_id, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_import.workspace_id, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if v_import.status = 'undone' then
    return jsonb_build_object(
      'import_id', v_import.id,
      'sale_id', v_import.sale_id,
      'status', 'undone',
      'already_undone', true
    );
  end if;

  for v_move in
    select sm.id, sm.ingredient_id, sm.qty_delta, sm.undone
    from public.stock_moves sm
    where sm.venue_id = v_import.venue_id
      and sm.sale_id = v_import.sale_id
      and sm.type = 'prodaja'
      and sm.undone = false
    order by sm.ingredient_id, sm.id
    for update
  loop
    v_restore := abs(v_move.qty_delta);

    insert into public.stock_levels (
      venue_id, workspace_id, ingredient_id, qty, min_qty, used_today, used_on
    )
    values (
      v_import.venue_id, v_import.workspace_id, v_move.ingredient_id, 0, 0, 0, v_today
    )
    on conflict (venue_id, ingredient_id) do nothing;

    select sl.id, sl.qty, sl.used_today, sl.used_on
      into v_level
    from public.stock_levels sl
    where sl.venue_id = v_import.venue_id
      and sl.ingredient_id = v_move.ingredient_id
    for update;

    if not found then
      raise exception 'LEVEL_MISSING' using errcode = 'P0001';
    end if;

    if v_level.used_on is distinct from v_today then
      update public.stock_levels
      set used_today = 0, used_on = v_today
      where id = v_level.id;
      v_level.used_today := 0;
      v_level.used_on := v_today;
    end if;

    v_next_qty := round(v_level.qty + v_restore, 4);
    v_next_used := greatest(0, round(v_level.used_today - v_restore, 4));

    update public.stock_levels
    set qty = v_next_qty, used_today = v_next_used, used_on = v_today
    where id = v_level.id;

    update public.stock_moves
    set undone = true
    where id = v_move.id;

    v_move_count := v_move_count + 1;
  end loop;

  update public.recipe_sales
  set undone = true
  where import_id = v_import.id
    and undone = false;

  update public.pos_imports
  set status = 'undone', undone_at = now()
  where id = v_import.id;

  return jsonb_build_object(
    'import_id', v_import.id,
    'sale_id', v_import.sale_id,
    'status', 'undone',
    'moves_restored', v_move_count,
    'already_undone', false
  );
end;
$$;

-- normativ_sales: was is_member(..., 'cook') in 20261222120000_normativ_sales.sql; returns cost/price data -> chef.
create or replace function public.normativ_sales(
  p_venue_id uuid,
  p_from date,
  p_to date
)
returns table (
  recipe_id uuid,
  portions numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_venue_id is null or p_from is null or p_to is null then
    raise exception 'INVALID_ARGS' using errcode = '22023';
  end if;

  if p_from > p_to then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;

  select v.workspace_id into v_workspace
  from public.venues v
  where v.id = p_venue_id;

  if v_workspace is null then
    raise exception 'VENUE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not public.is_member(v_workspace, 'chef') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_workspace, 'accounting_norms')
     and not public.workspace_has_feature(v_workspace, 'pos_import') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  return query
  select
    rs.recipe_id,
    sum(rs.portions)::numeric as portions
  from public.recipe_sales rs
  where rs.venue_id = p_venue_id
    and rs.workspace_id = v_workspace
    and rs.undone = false
    and rs.sale_date >= p_from
    and rs.sale_date <= p_to
  group by rs.recipe_id
  order by rs.recipe_id;
end;
$$;

-- refresh_recipe_cost_snapshot: was is_member(..., 'cook') in 20261213120300_premium_feature_guards.sql; returns cost/price data -> chef.
create or replace function public.refresh_recipe_cost_snapshot(p_recipe_id uuid)
returns table (
  recipe_id uuid,
  workspace_id uuid,
  portion_cost numeric,
  selling_price_net numeric,
  food_cost_pct numeric,
  target_food_cost_pct numeric,
  old_food_cost_pct numeric,
  skipped boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
  v_portions numeric;
  v_selling numeric;
  v_target numeric;
  v_name text;
  v_old_pct numeric;
  v_batch numeric := 0;
  v_line numeric;
  v_has_items boolean := false;
  v_portion numeric;
  v_pct numeric;
  v_item record;
begin
  if p_recipe_id is null then
    return;
  end if;

  select r.workspace_id, r.portions, r.selling_price_net, r.target_food_cost_pct, r.name
  into v_workspace, v_portions, v_selling, v_target, v_name
  from public.recipes r
  where r.id = p_recipe_id and (
    current_setting('role') in ('none', 'service_role')
    or public.is_member(r.workspace_id, 'chef')
  );

  if v_workspace is null then
    if current_setting('role') not in ('none', 'service_role') then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    return;
  end if;

  if current_setting('role') = 'authenticated' then
    perform tenant_private.require_billing_feature(v_workspace, 'foodCostAlarm');
  end if;

  select s.food_cost_pct into v_old_pct
  from public.recipe_cost_snapshot s
  where s.recipe_id = p_recipe_id;

  if v_portions is null or v_portions <= 0 then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  for v_item in
    select ri.quantity, i.unit, i.price, i.waste_percent
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe_id
  loop
    v_has_items := true;
    -- Stored recipe quantities use the ingredient unit (app convention).
    v_line := public.calc_line_cost(
      v_item.quantity,
      v_item.unit,
      v_item.price,
      v_item.unit,
      coalesce(v_item.waste_percent, 0)
    );
    if v_line is null then
      -- Unpriced / invalid ingredient → skip entire recipe (do not write zeros).
      recipe_id := p_recipe_id;
      workspace_id := v_workspace;
      portion_cost := null;
      selling_price_net := v_selling;
      food_cost_pct := null;
      target_food_cost_pct := v_target;
      old_food_cost_pct := v_old_pct;
      skipped := true;
      return next;
      return;
    end if;
    v_batch := v_batch + v_line;
  end loop;

  if not v_has_items then
    recipe_id := p_recipe_id;
    workspace_id := v_workspace;
    portion_cost := null;
    selling_price_net := v_selling;
    food_cost_pct := null;
    target_food_cost_pct := v_target;
    old_food_cost_pct := v_old_pct;
    skipped := true;
    return next;
    return;
  end if;

  v_portion := v_batch / v_portions;

  if v_selling is not null and v_selling > 0 then
    v_pct := (v_portion / v_selling) * 100;
  else
    v_pct := null;
  end if;

  insert into public.recipe_cost_snapshot as s (
    recipe_id,
    workspace_id,
    portion_cost,
    selling_price_net,
    food_cost_pct,
    target_food_cost_pct,
    computed_at
  )
  values (
    p_recipe_id,
    v_workspace,
    v_portion,
    v_selling,
    v_pct,
    coalesce(v_target, 30),
    now()
  )
  on conflict on constraint recipe_cost_snapshot_pkey do update
  set
    workspace_id = excluded.workspace_id,
    portion_cost = excluded.portion_cost,
    selling_price_net = excluded.selling_price_net,
    food_cost_pct = excluded.food_cost_pct,
    target_food_cost_pct = excluded.target_food_cost_pct,
    computed_at = excluded.computed_at;

  recipe_id := p_recipe_id;
  workspace_id := v_workspace;
  portion_cost := v_portion;
  selling_price_net := v_selling;
  food_cost_pct := v_pct;
  target_food_cost_pct := coalesce(v_target, 30);
  old_food_cost_pct := v_old_pct;
  skipped := false;
  return next;
end;
$$;

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261228120000_cook_price_isolation.sql

-- BEGIN MIGRATION: 20261228120100_stock_storage_location.sql
-- Redesign PR 3: stock_levels.storage_location (frizider | magacin | zamrzivac).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Redesign PR 3 — storage location per stock item (decision 5, §6.1).
-- Location lives on stock_levels (venue × ingredient). No new policy: the
-- column inherits stock_levels RLS (select cook+, insert/update chef+).
-- =====================================================================
alter table public.stock_levels
  add column if not exists storage_location text;

alter table public.stock_levels
  drop constraint if exists stock_levels_storage_location_check;

alter table public.stock_levels
  add constraint stock_levels_storage_location_check
  check (storage_location is null or storage_location in ('frizider', 'magacin', 'zamrzivac'));

comment on column public.stock_levels.storage_location is
  'Mesto u skladištu: frizider | magacin | zamrzivac. NULL = nije dodeljeno.';

create index if not exists stock_levels_venue_location_idx
  on public.stock_levels (venue_id, storage_location);

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261228120100_stock_storage_location.sql

-- BEGIN MIGRATION: 20261228120200_stock_requests.sql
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
-- END MIGRATION: 20261228120200_stock_requests.sql

-- BEGIN MIGRATION: 20261228120300_cook_waste_entry.sql
-- Redesign PR 4: cook_add_waste_entry (price-free cook waste path after cook price isolation).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Cook waste entry after price isolation (fix for 20261228120000).
-- §5.2 keeps the cook's minimum role for waste INSERT, but add_waste_entry
-- is SECURITY INVOKER and reads ingredients / recipes / recipe_cost_snapshot,
-- which are chef-only since PR 2, and it returns the full row with cost.
-- cook_add_waste_entry is the cook path: SECURITY DEFINER, search_path '',
-- is_member(..., 'cook') + waste_log feature check, cost computed server-side
-- (never accepted from the caller), returns no money columns, no stock
-- adjustment (adjust_stock stays chef-only).
-- =====================================================================
create or replace function public.cook_add_waste_entry(
  p_ingredient_id uuid default null,
  p_recipe_id uuid default null,
  p_quantity numeric default null,
  p_unit text default null,
  p_reason text default null,
  p_note text default null,
  p_client_id uuid default null
)
returns table (
  id uuid,
  workspace_id uuid,
  ingredient_id uuid,
  recipe_id uuid,
  name text,
  quantity numeric,
  unit text,
  reason text,
  client_id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $fn$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_workspace uuid;
  v_name text;
  v_unit text;
  v_cost numeric;
  v_row public.waste_entries;
begin
  if v_uid is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if (p_ingredient_id is not null) = (p_recipe_id is not null) then
    raise exception 'SUBJECT_XOR_REQUIRED' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity <= 0 or abs(p_quantity) > 1000000
     or round(p_quantity, 3) <> p_quantity then
    raise exception 'INVALID_QUANTITY' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in ('istek', 'pokvareno', 'ostatak', 'greška', 'ostalo') then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;
  if p_unit is not null and p_unit not in ('g', 'kg', 'ml', 'l', 'kom', 'pak') then
    raise exception 'INVALID_UNIT' using errcode = '22023';
  end if;

  if p_ingredient_id is not null then
    select i.workspace_id, i.name, i.unit::text, coalesce(i.price, 0)
      into v_workspace, v_name, v_unit, v_cost
    from public.ingredients i
    where i.id = p_ingredient_id;
  else
    select r.workspace_id, r.name into v_workspace, v_name
    from public.recipes r
    where r.id = p_recipe_id;
    v_unit := 'kom';
  end if;

  -- Same error for "missing" and "not yours": no existence oracle.
  if v_workspace is null or not public.is_member(v_workspace, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not public.workspace_has_feature(v_workspace, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if p_recipe_id is not null then
    select s.portion_cost into v_cost
    from public.recipe_cost_snapshot s
    where s.recipe_id = p_recipe_id;
    if v_cost is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;
  end if;

  -- Offline retry: only the caller's own entry is returned.
  if p_client_id is not null then
    select * into v_row from public.waste_entries w
    where w.client_id = p_client_id and w.created_by = v_uid;
    if found then
      return query select v_row.id, v_row.workspace_id, v_row.ingredient_id, v_row.recipe_id,
        v_row.ingredient_name_snapshot, v_row.quantity, v_row.unit, v_row.reason,
        v_row.client_id, v_row.created_at;
      return;
    end if;
  end if;

  insert into public.waste_entries (
    workspace_id, ingredient_id, recipe_id, ingredient_name_snapshot, quantity, unit,
    reason, unit_cost_snapshot, is_correction, note, created_by, client_id
  ) values (
    v_workspace, p_ingredient_id, p_recipe_id, v_name, p_quantity, coalesce(p_unit, v_unit),
    p_reason, v_cost, false, nullif(btrim(coalesce(p_note, '')), ''), v_uid, p_client_id
  )
  returning * into v_row;

  return query select v_row.id, v_row.workspace_id, v_row.ingredient_id, v_row.recipe_id,
    v_row.ingredient_name_snapshot, v_row.quantity, v_row.unit, v_row.reason,
    v_row.client_id, v_row.created_at;
end;
$fn$;

revoke all on function public.cook_add_waste_entry(uuid, uuid, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.cook_add_waste_entry(uuid, uuid, numeric, text, text, text, uuid) to authenticated;

$migration_sql$;
end
$apply_migration$;
-- END MIGRATION: 20261228120300_cook_waste_entry.sql

commit;
