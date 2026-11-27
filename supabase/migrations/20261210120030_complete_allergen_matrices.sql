-- One JSON result keeps PostgREST's row limit from omitting allergens.
create function public.recipe_allergen_ingredients(p_recipe_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ri.ingredient_id,
    'name', i.name,
    'allergens', coalesce(a.items, '[]'::jsonb)
  ) order by i.name, ri.ingredient_id), '[]'::jsonb)
  from public.recipe_items ri
  left join public.ingredients i on i.id = ri.ingredient_id and i.workspace_id = ri.workspace_id
  left join lateral (
    select jsonb_agg(jsonb_build_object('code', ia.allergen_code, 'presence', ia.presence)) as items
    from public.ingredient_allergens ia where ia.ingredient_id = i.id
  ) a on true
  where ri.recipe_id = p_recipe_id
$$;

create function public.menu_allergen_totals(p_workspace_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
begin
  if exists (
    select from public.recipe_items ri
    left join public.ingredients i on i.id = ri.ingredient_id and i.workspace_id = ri.workspace_id
    where ri.workspace_id = p_workspace_id and i.id is null
  ) then
    raise exception 'Menu has recipe ingredients outside the visible workspace';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'name', r.name,
      'totals', coalesce(t.items, '[]'::jsonb)
    ) order by r.name, r.id), '[]'::jsonb)
    from public.recipes r
    left join lateral (
      select jsonb_agg(jsonb_build_object('code', a.allergen_code, 'presence', a.presence)) as items
      from public.recipe_allergens a
      where a.recipe_id = r.id
    ) t on true
    where r.workspace_id = p_workspace_id
  );
end
$$;

revoke all on function public.recipe_allergen_ingredients(uuid), public.menu_allergen_totals(uuid)
  from public, anon;
grant execute on function public.recipe_allergen_ingredients(uuid), public.menu_allergen_totals(uuid)
  to authenticated;
