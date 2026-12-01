/**
 * Sastojci page meta (§9.3): supplier names, recipe usage, 30-day price change.
 * Pure helpers for tests; the page loads the rows (chef+, RLS-scoped).
 */
import { lineCost, type CalcUnit } from "@/lib/calc/foodcost";

export type IngredientMeta = {
  supplierName: string | null;
  recipeCount: number;
  /** Percent change vs ~30 days ago; null when unknown (no history). */
  change30: number | null;
};

export type IngredientsPageMeta = {
  byId: Record<string, IngredientMeta>;
  supplierCount: number;
  topSupplier: { name: string; count: number } | null;
  /** ISO date of the latest price change (history) or ingredient update. */
  pricesUpdatedAt: string | null;
  /** D25; null hides the KPI (no sales this month). */
  costLeader?: (CostShareLeader & { month: string }) | null;
};

const DAY = 86_400_000;

export type CostShareLeader = { ingredientId: string; name: string; pct: number };

/**
 * D25 "Najveći udeo u trošku": ingredient with the largest share of food cost
 * for sold portions this month. Per portion = Σ lineCost / recipe portions
 * (same rule as recipe_cost_snapshot). Null when nothing was sold.
 */
export function costShareLeader(input: {
  sales: Array<{ recipeId: string; portions: number }>;
  recipes: Array<{ id: string; portions: number }>;
  items: Array<{
    recipeId: string;
    ingredientId: string;
    name: string;
    quantity: number;
    unit: CalcUnit;
    price: number;
    wastePercent: number;
  }>;
}): CostShareLeader | null {
  const sold = new Map<string, number>();
  for (const sale of input.sales) {
    if (!(sale.portions > 0)) continue;
    sold.set(sale.recipeId, (sold.get(sale.recipeId) ?? 0) + sale.portions);
  }
  if (sold.size === 0) return null;
  const portionsBy = new Map(input.recipes.map((r) => [r.id, r.portions]));
  const byIngredient = new Map<string, { name: string; cost: number }>();
  let total = 0;
  for (const item of input.items) {
    const qty = sold.get(item.recipeId);
    const portions = portionsBy.get(item.recipeId);
    if (!qty || !portions || !(portions > 0)) continue;
    const cost =
      (lineCost({
        quantity: item.quantity,
        quantityUnit: item.unit,
        price: item.price,
        priceUnit: item.unit,
        lossPercent: item.wastePercent,
      }) /
        portions) *
      qty;
    if (!Number.isFinite(cost) || cost <= 0) continue;
    total += cost;
    const cur = byIngredient.get(item.ingredientId) ?? { name: item.name, cost: 0 };
    cur.cost += cost;
    byIngredient.set(item.ingredientId, cur);
  }
  if (!(total > 0)) return null;
  const [id, top] = [...byIngredient.entries()].sort(
    (a, b) => b[1].cost - a[1].cost || a[1].name.localeCompare(b[1].name, "sr"),
  )[0];
  return { ingredientId: id, name: top.name, pct: Math.round((top.cost / total) * 100) };
}

const MONTH_LOCATIVE = [
  "januaru", "februaru", "martu", "aprilu", "maju", "junu",
  "julu", "avgustu", "septembru", "oktobru", "novembru", "decembru",
];

/** "novembru" for a YYYY-MM-DD date (Serbian locative, Latin script). */
export function monthLocative(isoDate: string): string {
  const m = Number(isoDate.slice(5, 7));
  return MONTH_LOCATIVE[(m - 1 + 12) % 12] ?? "";
}

export function priceChange30(
  currentPrice: number,
  history: Array<{ price: number; recordedAt: string }>,
  now: Date,
): number | null {
  if (!(currentPrice >= 0) || history.length === 0) return null;
  const cutoff = now.getTime() - 30 * DAY;
  const sorted = [...history]
    .map((h) => ({ price: h.price, t: new Date(h.recordedAt).getTime() }))
    .filter((h) => Number.isFinite(h.t) && Number.isFinite(h.price))
    .sort((a, b) => a.t - b.t);
  if (sorted.length === 0) return null;
  const before = sorted.filter((h) => h.t <= cutoff);
  const baseline = before.length ? before[before.length - 1] : sorted[0];
  if (!(baseline.price > 0)) return null;
  const pct = ((currentPrice - baseline.price) / baseline.price) * 100;
  return Math.abs(pct) < 0.05 ? 0 : Math.round(pct * 10) / 10;
}

export function buildIngredientsMeta(input: {
  ingredients: Array<{ id: string; price: number; supplierId: string | null; updatedAt: string | null }>;
  suppliers: Array<{ id: string; name: string }>;
  recipeItems: Array<{ ingredientId: string; recipeId: string }>;
  history: Array<{ ingredientId: string; price: number; recordedAt: string }> | null;
  now?: Date;
}): IngredientsPageMeta {
  const now = input.now ?? new Date();
  const supplierNames = new Map(input.suppliers.map((s) => [s.id, s.name]));
  const recipesBy = new Map<string, Set<string>>();
  for (const item of input.recipeItems) {
    const set = recipesBy.get(item.ingredientId) ?? new Set<string>();
    set.add(item.recipeId);
    recipesBy.set(item.ingredientId, set);
  }
  const historyBy = new Map<string, Array<{ price: number; recordedAt: string }>>();
  let latest: string | null = null;
  for (const h of input.history ?? []) {
    const list = historyBy.get(h.ingredientId) ?? [];
    list.push({ price: h.price, recordedAt: h.recordedAt });
    historyBy.set(h.ingredientId, list);
    if (!latest || h.recordedAt > latest) latest = h.recordedAt;
  }
  const bySupplier = new Map<string, number>();
  const byId: Record<string, IngredientMeta> = {};
  for (const ing of input.ingredients) {
    const supplierName = ing.supplierId ? supplierNames.get(ing.supplierId) ?? null : null;
    if (supplierName) bySupplier.set(supplierName, (bySupplier.get(supplierName) ?? 0) + 1);
    if (!input.history && ing.updatedAt && (!latest || ing.updatedAt > latest)) latest = ing.updatedAt;
    byId[ing.id] = {
      supplierName,
      recipeCount: recipesBy.get(ing.id)?.size ?? 0,
      change30: input.history ? priceChange30(ing.price, historyBy.get(ing.id) ?? [], now) : null,
    };
  }
  if (!latest) {
    for (const ing of input.ingredients) {
      if (ing.updatedAt && (!latest || ing.updatedAt > latest)) latest = ing.updatedAt;
    }
  }
  const top = [...bySupplier.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "sr"))[0];
  return {
    byId,
    supplierCount: bySupplier.size,
    topSupplier: top ? { name: top[0], count: top[1] } : null,
    pricesUpdatedAt: latest,
  };
}
