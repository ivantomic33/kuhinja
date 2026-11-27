-- Bind both quote references to the same workspace so RLS also guards foreign IDs.
alter table public.ingredients add constraint ingredients_workspace_id_id_key unique (workspace_id, id);
alter table public.suppliers add constraint suppliers_workspace_id_id_key unique (workspace_id, id);

create table public.supplier_prices (
  workspace_id uuid not null,
  ingredient_id uuid not null,
  supplier_id uuid not null,
  price numeric(12, 2) not null check (price > 0 and price <= 9999999999.99),
  valid_from date not null,
  primary key (ingredient_id, supplier_id, valid_from),
  foreign key (workspace_id, ingredient_id)
    references public.ingredients (workspace_id, id) on delete cascade,
  foreign key (workspace_id, supplier_id)
    references public.suppliers (workspace_id, id) on delete cascade
);
create index supplier_prices_workspace_supplier_idx on public.supplier_prices (workspace_id, supplier_id);

alter table public.supplier_prices enable row level security;
revoke all on public.supplier_prices from public, anon, authenticated;
grant select, insert, update on public.supplier_prices to authenticated;

create policy supplier_prices_select_member on public.supplier_prices
  for select to authenticated using (public.is_member(workspace_id, 'cook'));
create policy supplier_prices_insert_chef on public.supplier_prices
  for insert to authenticated with check (public.is_member(workspace_id, 'chef'));
create policy supplier_prices_update_chef on public.supplier_prices
  for update to authenticated
  using (public.is_member(workspace_id, 'chef'))
  with check (public.is_member(workspace_id, 'chef'));

create view public.current_supplier_prices with (security_invoker = true) as
select distinct on (p.ingredient_id, p.supplier_id)
  p.workspace_id, p.ingredient_id, p.supplier_id, s.name as supplier_name, p.price, p.valid_from
from public.supplier_prices p
join public.suppliers s on s.workspace_id = p.workspace_id and s.id = p.supplier_id
where p.valid_from <= (now() at time zone 'Europe/Belgrade')::date
order by p.ingredient_id, p.supplier_id, p.valid_from desc;

revoke all on public.current_supplier_prices from public, anon, authenticated;
grant select on public.current_supplier_prices to authenticated;
