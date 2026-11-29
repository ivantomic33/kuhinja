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
