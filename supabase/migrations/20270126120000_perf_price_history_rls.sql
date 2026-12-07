-- Performance (no behavior change): evaluate the membership/plan check once per
-- workspace the caller belongs to, not once per row. is_member() already
-- requires a workspace_members row for auth.uid(), so filtering on the caller's
-- memberships is equivalent. Measured on the dashboard price-change window
-- (502 rows): 821 ms -> 12 ms.

alter policy ingredient_price_history_select_chef on public.ingredient_price_history
  using (
    workspace_id in (
      select wm.workspace_id
      from public.workspace_members wm
      where wm.user_id = (select auth.uid())
        and public.is_member(wm.workspace_id, 'chef')
        and public.workspace_has_feature(wm.workspace_id, 'priceHistory')
    )
  );
