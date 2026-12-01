/**
 * Recepti KPIs (§9.2) over ALL recipes of the venue, from recipe_cost_snapshot
 * (the list itself is paginated). Pure for tests.
 */
import { isOverVenueTarget, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";

export type RecipeStats = {
  /** Recipes with a cost snapshot. */
  costed: number;
  avgPortionCost: number | null;
  avgFoodCostPct: number | null;
  overTarget: number;
};

export function computeRecipeStats(
  rows: Array<{ portion_cost: number | string | null; food_cost_pct: number | string | null }>,
  target: VenueFoodCostTarget,
): RecipeStats {
  const costs = rows.map((r) => Number(r.portion_cost)).filter((n) => Number.isFinite(n) && n > 0);
  const pcts = rows
    .map((r) => (r.food_cost_pct == null ? NaN : Number(r.food_cost_pct)))
    .filter((n) => Number.isFinite(n) && n > 0);
  const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  return {
    costed: costs.length,
    avgPortionCost: avg(costs),
    avgFoodCostPct: avg(pcts),
    overTarget: pcts.filter((p) => isOverVenueTarget(p, target)).length,
  };
}

/** Predlog cene: net price that puts food cost at the middle of the target band. */
export function suggestedPrice(portionCost: number | null | undefined, target: VenueFoodCostTarget): number | null {
  if (portionCost == null || !Number.isFinite(portionCost) || portionCost <= 0) return null;
  const mid = (target.min + target.max) / 2;
  if (mid <= 0) return null;
  return Math.round(portionCost / (mid / 100) / 10) * 10;
}
