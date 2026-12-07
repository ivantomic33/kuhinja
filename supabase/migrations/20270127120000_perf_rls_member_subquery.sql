-- Performance (no behavior change): same rewrite as
-- 20270126120000_perf_price_history_rls.sql, applied to every remaining read
-- policy whose predicate is a plain is_member()/workspace_has_feature() call on
-- workspace_id. The per-row SECURITY DEFINER call becomes one hashed subplan per
-- query over the caller's own memberships. Equivalent because is_member() and
-- workspace_has_feature() are only true for workspaces where auth.uid() has a
-- workspace_members row (service_role bypasses RLS, so its branch never runs here).
-- Measured on ingredients (502 rows, owner, aal2): 124.5 ms -> 2.3 ms.
--
-- Left as-is on purpose:
--   workspace_members_*  (subquery on the same table would recurse through RLS)
--   alerts_require_paid_access  (feature depends on the row's kind column)
--   workspaces_select_member  (keyed on id, one row per membership)
--   write policies  (single-row writes; per-row cost is negligible)
--
-- Rollback: alter each policy back to its original predicate, e.g.
--   alter policy ingredients_select_chef on public.ingredients
--     using (public.is_member(workspace_id, 'chef'));

alter policy alerts_select_chef on public.alerts
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy checklist_runs_select_member on public.checklist_runs
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy checklist_templates_select_member on public.checklist_templates
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy digest_runs_select_manager on public.digest_runs
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'manager')
    )
  );

alter policy floor_plans_select_member on public.floor_plans
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy floor_tables_select_member on public.floor_tables
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy google_connections_select_manager on public.google_connections
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'manager')
    )
  );

alter policy google_reviews_require_paid_access on public.google_reviews
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'reviewAlerts')
    )
  );

alter policy google_reviews_select_chef on public.google_reviews
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy haccp_entries_select_member on public.haccp_entries
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy ingredients_select_chef on public.ingredients
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy pos_imports_select_member on public.pos_imports
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
        and public.workspace_has_feature(wm.workspace_id, 'pos_import')
    )
  );

alter policy pos_item_mappings_select_member on public.pos_item_mappings
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
        and public.workspace_has_feature(wm.workspace_id, 'pos_import')
    )
  );

alter policy purchase_orders_require_paid_access on public.purchase_orders
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'stockAlerts')
    )
  )
  with check (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'stockAlerts')
    )
  );

alter policy purchase_orders_select_chef on public.purchase_orders
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy recipe_cost_snapshot_require_paid_access on public.recipe_cost_snapshot
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'foodCostAlarm')
    )
  );

alter policy recipe_cost_snapshot_select_chef on public.recipe_cost_snapshot
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy recipe_items_select_chef on public.recipe_items
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy recipe_sales_select_chef on public.recipe_sales
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
        and (public.workspace_has_feature(wm.workspace_id, 'pos_import')
          or public.workspace_has_feature(wm.workspace_id, 'accounting_norms'))
    )
  );

alter policy recipes_select_chef on public.recipes
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy shift_checklist_items_select_member on public.shift_checklist_items
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy stock_levels_select_member on public.stock_levels
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy stock_movements_require_paid_access on public.stock_movements
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'stockAlerts')
    )
  );

alter policy stock_movements_select_chef on public.stock_movements
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy stock_moves_select_chef on public.stock_moves
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy stock_requests_select_chef on public.stock_requests
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy suppliers_require_paid_access on public.suppliers
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'stockAlerts')
    )
  )
  with check (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.workspace_has_feature(wm.workspace_id, 'stockAlerts')
    )
  );

alter policy suppliers_select_cook on public.suppliers
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy table_reservations_select_member on public.table_reservations
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy venue_locations_select_member on public.venue_locations
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy venue_menus_select_member on public.venue_menus
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
    )
  );

alter policy venues_select_member on public.venues
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'cook')
    )
  );

alter policy waste_entries_select_chef on public.waste_entries
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
        and public.workspace_has_feature(wm.workspace_id, 'waste_log')
    )
  );

alter policy workspace_invites_select_manager on public.workspace_invites
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'manager')
    )
  );
