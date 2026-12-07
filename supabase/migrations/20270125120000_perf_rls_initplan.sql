-- Performance advisor fixes (no behavior change).
-- 1. auth_rls_initplan: wrap auth.uid() in a scalar subquery so Postgres
--    evaluates it once per statement instead of once per row.
-- 2. duplicate_index: drop indexes identical to another index on the table.

alter policy workspace_members_select_own on public.workspace_members
  using (user_id = (select auth.uid()));

alter policy pilot_access_owner_read on public.pilot_access
  using ((select auth.uid()) = user_id);

alter policy venues_insert_manager on public.venues
  with check (public.is_member(workspace_id, 'manager'::text) and owner_id = (select auth.uid()));

alter policy haccp_entries_insert_member on public.haccp_entries
  with check (public.is_member(workspace_id, 'cook'::text) and created_by = (select auth.uid()));

alter policy waste_entries_insert_member on public.waste_entries
  with check (
    public.is_member(workspace_id, 'cook'::text)
    and public.workspace_has_feature(workspace_id, 'waste_log'::text)
    and created_by = (select auth.uid())
  );

-- Same columns as recipe_cost_snapshot_pkey (recipe_id); ON CONFLICT (recipe_id) still infers the pkey.
drop index if exists public.recipe_cost_snapshot_recipe_id_uidx;
-- Same (owner_id, created_at) as idx_venues_owner_id_created_at.
drop index if exists public.venues_owner_created_idx;
