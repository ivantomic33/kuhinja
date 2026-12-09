-- QA-001: recipe_items.quantity and stock_levels.qty are stored in the ingredient's
-- own unit (no unit column). Changing ingredients.unit (kg → kom, even kg → g)
-- silently reinterprets those numbers, so food cost and stock go wrong. Block the
-- change while anything depends on it; the user creates a new ingredient instead.

create or replace function public.ingredients_lock_unit_in_use()
returns trigger
language plpgsql
security definer -- sees every dependent row, not only the ones RLS shows the caller
set search_path = ''
as $$
begin
  if new.unit is distinct from old.unit and (
    exists (select 1 from public.recipe_items ri where ri.ingredient_id = old.id)
    or exists (select 1 from public.stock_levels sl where sl.ingredient_id = old.id and sl.qty <> 0)
  ) then
    raise exception 'UNIT_IN_USE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.ingredients_lock_unit_in_use() from public, anon, authenticated;

drop trigger if exists ingredients_lock_unit_in_use on public.ingredients;
create trigger ingredients_lock_unit_in_use
  before update of unit on public.ingredients
  for each row execute function public.ingredients_lock_unit_in_use();
