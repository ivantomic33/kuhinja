-- Menu allergen matrix (port of feature/1-allergens print view).
--
--  * public.menu_allergen_totals(workspace) returns every recipe of the
--    workspace with its aggregated allergens as ONE jsonb value, so the
--    PostgREST row limit can never drop allergens from a long menu.
--  * Allergens carry no money, so cooks may read it (is_member 'cook').
--    Cooks cannot select recipes / recipe_items directly (cook price
--    isolation), hence security definer with an explicit membership check.
--  * Respects the 'allergens' plan feature: raises UPGRADE_REQUIRED.
--
-- Editor-safe: the whole body is ONE statement (a DO block that executes it),
-- so it applies completely or not at all. Re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

create or replace function public.menu_allergen_totals(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null or p_workspace_id is null
     or not public.is_member(p_workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(p_workspace_id, 'allergens') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'name', r.name,
      'totals', coalesce(t.items, '[]'::jsonb)
    ) order by lower(r.name), r.id), '[]'::jsonb)
    from public.recipes r
    left join lateral (
      select jsonb_agg(jsonb_build_object('code', a.allergen_code, 'presence', a.presence)
                       order by a.allergen_code) as items
      from (
        select ia.allergen_code,
               case when bool_or(ia.presence = 'contains') then 'contains' else 'trace' end as presence
        from public.recipe_items ri
        join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
        where ri.recipe_id = r.id
        group by ia.allergen_code
      ) a
    ) t on true
    where r.workspace_id = p_workspace_id
  );
end;
$fn$;

revoke all on function public.menu_allergen_totals(uuid) from public, anon;
grant execute on function public.menu_allergen_totals(uuid) to authenticated;

  $migration_sql$;
end
$apply_migration$;
