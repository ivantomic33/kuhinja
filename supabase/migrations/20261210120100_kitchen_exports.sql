-- Export projections use the caller's workspace RLS on every source table.
create view public.ingredient_export_rows with (security_invoker = true) as
select workspace_id, id, name, unit, price, waste_percent, notes
from public.ingredients;

create view public.recipe_export_rows with (security_invoker = true) as
select r.workspace_id, r.id, r.name, r.description, r.portions, r.selling_price,
  coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'quantity', ri.quantity,
        'ingredients', jsonb_build_object(
          'name', i.name, 'unit', i.unit, 'price', i.price, 'waste_percent', i.waste_percent
        )
      ) order by ri.id
    )
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id and i.workspace_id = r.workspace_id
    where ri.recipe_id = r.id and ri.workspace_id = r.workspace_id
  ), '[]'::jsonb) as recipe_items
from public.recipes r;

revoke all on public.ingredient_export_rows, public.recipe_export_rows from public, anon, authenticated;
grant select on public.ingredient_export_rows, public.recipe_export_rows to authenticated;
