-- Supplier price quotes per ingredient, so a chef can compare suppliers.
--
--  * supplier_prices: one price per (ingredient, supplier, valid_from).
--  * current_supplier_prices: the latest quote per ingredient and supplier
--    that is already valid today (Europe/Belgrade).
--  * Both references are bound to the same workspace, so RLS also guards
--    the foreign ids.
--  * Prices are money: SELECT is chef+ like every other money table
--    (see 20261228120000_cook_price_isolation.sql).
--
-- Editor-safe: the whole body is ONE statement (a DO block that executes it),
-- so it applies completely or not at all. Re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ingredients_workspace_id_id_key'
      and conrelid = 'public.ingredients'::regclass
  ) then
    alter table public.ingredients
      add constraint ingredients_workspace_id_id_key unique (workspace_id, id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'suppliers_workspace_id_id_key'
      and conrelid = 'public.suppliers'::regclass
  ) then
    alter table public.suppliers
      add constraint suppliers_workspace_id_id_key unique (workspace_id, id);
  end if;
end
$constraints$;

create table if not exists public.supplier_prices (
  workspace_id uuid not null,
  ingredient_id uuid not null,
  supplier_id uuid not null,
  price numeric(12, 2) not null check (price > 0 and price <= 9999999999.99),
  valid_from date not null,
  created_at timestamptz not null default now(),
  primary key (ingredient_id, supplier_id, valid_from),
  foreign key (workspace_id, ingredient_id)
    references public.ingredients (workspace_id, id) on delete cascade,
  foreign key (workspace_id, supplier_id)
    references public.suppliers (workspace_id, id) on delete cascade
);
create index if not exists supplier_prices_workspace_supplier_idx
  on public.supplier_prices (workspace_id, supplier_id);
create index if not exists supplier_prices_workspace_ingredient_idx
  on public.supplier_prices (workspace_id, ingredient_id, valid_from desc);

alter table public.supplier_prices enable row level security;
revoke all on public.supplier_prices from public, anon, authenticated;
grant select, insert, update, delete on public.supplier_prices to authenticated;

drop policy if exists supplier_prices_select_chef on public.supplier_prices;
create policy supplier_prices_select_chef on public.supplier_prices
  for select to authenticated using (public.is_member(workspace_id, 'chef'));
drop policy if exists supplier_prices_insert_chef on public.supplier_prices;
create policy supplier_prices_insert_chef on public.supplier_prices
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
drop policy if exists supplier_prices_update_chef on public.supplier_prices;
create policy supplier_prices_update_chef on public.supplier_prices
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));
drop policy if exists supplier_prices_delete_chef on public.supplier_prices;
create policy supplier_prices_delete_chef on public.supplier_prices
  for delete to authenticated using (public.is_member(workspace_id, 'chef'));

create or replace view public.current_supplier_prices with (security_invoker = true) as
select distinct on (p.ingredient_id, p.supplier_id)
  p.workspace_id, p.ingredient_id, p.supplier_id, s.name as supplier_name, p.price, p.valid_from
from public.supplier_prices p
join public.suppliers s on s.workspace_id = p.workspace_id and s.id = p.supplier_id
where p.valid_from <= (now() at time zone 'Europe/Belgrade')::date
order by p.ingredient_id, p.supplier_id, p.valid_from desc;

revoke all on public.current_supplier_prices from public, anon, authenticated;
grant select on public.current_supplier_prices to authenticated;

  $migration_sql$;
end
$apply_migration$;
