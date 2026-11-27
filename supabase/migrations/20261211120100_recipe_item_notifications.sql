-- Compare costs before and after one complete recipe edit.
create function public.replace_recipe_items_with_notification(p_recipe_id uuid, p_items jsonb)
returns table (id uuid, ingredient_id uuid, quantity numeric)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_recipe public.recipes;
  v_before numeric;
  v_after numeric;
  v_change numeric;
begin
  select r.* into v_recipe
  from public.recipes r
  where r.id = p_recipe_id and public.is_member(r.workspace_id, 'chef')
  for update;

  if not found then
    raise exception 'Recipe is not accessible' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Expected recipe items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 500 then
    raise exception 'Invalid number of recipe items' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) item(ingredient_id uuid, quantity numeric)
    left join public.ingredients i on i.id = item.ingredient_id
      and i.workspace_id = v_recipe.workspace_id and i.venue_id = v_recipe.venue_id
    where i.id is null or item.quantity is null
       or item.quantity <= 0 or item.quantity >= 'Infinity'::numeric
  ) then
    raise exception 'Invalid recipe item' using errcode = '22023';
  end if;

  v_before := public.notification_recipe_portion_cost(p_recipe_id);

  delete from public.recipe_items ri where ri.recipe_id = p_recipe_id;
  return query
    insert into public.recipe_items as ri (recipe_id, workspace_id, ingredient_id, quantity)
    select p_recipe_id, v_recipe.workspace_id, item.ingredient_id, item.quantity
    from jsonb_to_recordset(p_items) item(ingredient_id uuid, quantity numeric)
    returning ri.id, ri.ingredient_id, ri.quantity;

  v_after := public.notification_recipe_portion_cost(p_recipe_id);
  if v_before > 0 and v_after is not null then
    v_change := abs(v_after - v_before) / v_before * 100;
    if v_change > 5 then
      insert into public.notifications (user_id, workspace_id, kind, title, message, data)
      select wm.user_id, v_recipe.workspace_id, 'recipe_cost_change',
        'Promena troška recepta',
        format('Trošak recepta %s promenjen je za %s%%.', v_recipe.name, round(v_change, 1)),
        jsonb_build_object(
          'recipe_id', p_recipe_id, 'recipe_name', v_recipe.name,
          'old_cost', round(v_before, 6), 'new_cost', round(v_after, 6),
          'change_percent', round(v_change, 4), 'cause', 'recipe_items'
        )
      from public.workspace_members wm where wm.workspace_id = v_recipe.workspace_id;
    end if;
  end if;
end
$$;

revoke all on function public.replace_recipe_items_with_notification(uuid, jsonb) from public, anon;
grant execute on function public.replace_recipe_items_with_notification(uuid, jsonb) to authenticated;
