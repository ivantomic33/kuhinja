/**
 * Jutarnji brief (Tabla, owner/manager): yesterday's sales, top dishes,
 * stock running out and warnings — one card, no clicks.
 *
 * Pure and dependency-free at runtime (only `import type`) so it runs in
 * the browser, on the server and under `node --test`.
 */
import type { HeroSale } from "./hero";
import type { TablaPriceChange, TablaStockRow } from "./tabla";
import type { TablaGap } from "./today";
import type { VarianceResult } from "../stock/variance";

export type BriefTarget = { min: number; max: number };

export type BriefSales = {
  revenue: number;
  portions: number;
  /** Ingredient cost of the portions that have a recipe cost. */
  cost: number;
  /** Food cost % over costed sales only; null when nothing is costed. */
  pct: number | null;
  /** Same weekday one week earlier. */
  compareRevenue: number;
  /** Revenue change vs `compareRevenue` in %; null when there is nothing to compare. */
  deltaPct: number | null;
};

export type BriefDish = {
  recipeId: string;
  name: string;
  portions: number;
  revenue: number;
  pct: number | null;
  over: boolean;
};

export type BriefWarning =
  | { kind: "dayOverTarget"; severity: "crit"; pct: number; max: number }
  | { kind: "dishesOverTarget"; severity: "warn"; count: number; worst: string; pct: number }
  | { kind: "revenueDrop"; severity: "warn"; deltaPct: number }
  | { kind: "missingCost"; severity: "info"; count: number }
  | { kind: "waste"; severity: "warn" | "info"; amount: number }
  | { kind: "priceUp"; severity: "info"; change: TablaPriceChange }
  | { kind: "gap"; severity: "warn"; gap: TablaGap }
  | { kind: "draftOrders"; severity: "info"; count: number }
  | { kind: "consumption"; severity: "crit" | "warn"; count: number; worst: VarianceResult };

export type DailyBrief = {
  /** Yesterday in Europe/Belgrade (YYYY-MM-DD). */
  day: string;
  compareDay: string;
  /** null = no sales imported for yesterday. */
  sales: BriefSales | null;
  top: BriefDish[];
  stock: { rows: TablaStockRow[]; more: number } | null;
  warnings: BriefWarning[];
};

export const BRIEF_TOP_DISHES = 5;
export const BRIEF_STOCK_WARN = 3;
export const BRIEF_REVENUE_DROP_PCT = -20;
export const BRIEF_WASTE_WARN_SHARE = 0.03;

const DAY_MS = 86_400_000;

export function briefAddDays(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);
}

type Totals = { revenue: number; portions: number; cost: number; costedRevenue: number };

function sum(sales: readonly HeroSale[], costs: ReadonlyMap<string, number>): Totals {
  const out: Totals = { revenue: 0, portions: 0, cost: 0, costedRevenue: 0 };
  for (const sale of sales) {
    if (!(sale.portions > 0) || !Number.isFinite(sale.price)) continue;
    const revenue = sale.price * sale.portions;
    out.revenue += revenue;
    out.portions += sale.portions;
    const portionCost = costs.get(sale.recipeId);
    if (portionCost !== undefined && portionCost > 0) {
      out.cost += portionCost * sale.portions;
      out.costedRevenue += revenue;
    }
  }
  return out;
}

const pctOf = (cost: number, revenue: number) => (revenue > 0 ? (cost / revenue) * 100 : null);

/** Yesterday's totals vs the same weekday last week; null when yesterday has no sales. */
export function briefSales(
  sales: readonly HeroSale[],
  costs: ReadonlyMap<string, number>,
  day: string,
): BriefSales | null {
  const current = sum(sales.filter((sale) => sale.saleDate === day), costs);
  if (current.portions === 0) return null;
  const compareDay = briefAddDays(day, -7);
  const previous = sum(sales.filter((sale) => sale.saleDate === compareDay), costs);
  return {
    revenue: current.revenue,
    portions: current.portions,
    cost: current.cost,
    pct: pctOf(current.cost, current.costedRevenue),
    compareRevenue: previous.revenue,
    deltaPct: previous.revenue > 0 ? ((current.revenue - previous.revenue) / previous.revenue) * 100 : null,
  };
}

/** Every dish sold on `day`, by revenue (then portions, then name). */
export function dishesForDay(
  sales: readonly HeroSale[],
  costs: ReadonlyMap<string, number>,
  names: ReadonlyMap<string, string>,
  day: string,
  target: BriefTarget,
): BriefDish[] {
  const byRecipe = new Map<string, { portions: number; revenue: number }>();
  for (const sale of sales) {
    if (sale.saleDate !== day || !(sale.portions > 0) || !Number.isFinite(sale.price)) continue;
    const row = byRecipe.get(sale.recipeId) ?? { portions: 0, revenue: 0 };
    row.portions += sale.portions;
    row.revenue += sale.price * sale.portions;
    byRecipe.set(sale.recipeId, row);
  }
  const dishes: BriefDish[] = [];
  for (const [recipeId, row] of byRecipe) {
    const portionCost = costs.get(recipeId);
    const pct = portionCost !== undefined && portionCost > 0 ? pctOf(portionCost * row.portions, row.revenue) : null;
    dishes.push({
      recipeId,
      name: names.get(recipeId) ?? "",
      portions: row.portions,
      revenue: row.revenue,
      pct,
      over: pct !== null && pct > target.max,
    });
  }
  return dishes.sort((a, b) =>
    b.revenue - a.revenue || b.portions - a.portions || a.name.localeCompare(b.name, "sr"));
}

/** All crit rows plus the first few warn rows (input is already crit-first, lowest level first). */
export function briefStock(rows: readonly TablaStockRow[]): { rows: TablaStockRow[]; more: number } {
  const crit = rows.filter((row) => row.status === "crit");
  const warn = rows.filter((row) => row.status === "warn");
  const shown = [...crit, ...warn.slice(0, BRIEF_STOCK_WARN)];
  return { rows: shown, more: rows.length - shown.length };
}

const SEVERITY_ORDER = { crit: 0, warn: 1, info: 2 } as const;

export function briefWarnings(input: {
  sales: BriefSales | null;
  dishes: readonly BriefDish[];
  target: BriefTarget;
  wasteAmount: number | null;
  priceChanges: readonly TablaPriceChange[] | null;
  gap: TablaGap | null;
  draftOrders: number | null;
  /** Flagged (level ≠ ok) odstupanja from a recent popis, worst first. */
  variance?: readonly VarianceResult[] | null;
}): BriefWarning[] {
  const out: BriefWarning[] = [];
  const { sales, target } = input;
  if (sales?.pct != null && sales.pct > target.max) {
    out.push({ kind: "dayOverTarget", severity: "crit", pct: sales.pct, max: target.max });
  }
  const over = input.dishes.filter((dish) => dish.over && dish.pct !== null);
  if (over.length > 0) {
    const worst = over.reduce((a, b) => ((b.pct ?? 0) > (a.pct ?? 0) ? b : a));
    out.push({ kind: "dishesOverTarget", severity: "warn", count: over.length, worst: worst.name, pct: worst.pct ?? 0 });
  }
  if (sales?.deltaPct != null && sales.deltaPct <= BRIEF_REVENUE_DROP_PCT) {
    out.push({ kind: "revenueDrop", severity: "warn", deltaPct: sales.deltaPct });
  }
  if (input.gap) out.push({ kind: "gap", severity: "warn", gap: input.gap });
  const topVariance = input.variance?.[0];
  if (topVariance) {
    out.push({ kind: "consumption", severity: topVariance.level === "crit" ? "crit" : "warn", count: input.variance!.length, worst: topVariance });
  }
  if (input.wasteAmount !== null && input.wasteAmount > 0) {
    const heavy = sales !== null && sales.revenue > 0 && input.wasteAmount / sales.revenue >= BRIEF_WASTE_WARN_SHARE;
    out.push({ kind: "waste", severity: heavy ? "warn" : "info", amount: input.wasteAmount });
  }
  const up = input.priceChanges?.find((change) => change.changePct > 0);
  if (up) out.push({ kind: "priceUp", severity: "info", change: up });
  const missing = input.dishes.filter((dish) => dish.pct === null).length;
  if (missing > 0) out.push({ kind: "missingCost", severity: "info", count: missing });
  if (input.draftOrders !== null && input.draftOrders > 0) {
    out.push({ kind: "draftOrders", severity: "info", count: input.draftOrders });
  }
  // Stable sort keeps the insertion order inside each severity.
  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function buildDailyBrief(input: {
  /** Today in Europe/Belgrade; the brief covers the day before. */
  today: string;
  sales: readonly HeroSale[];
  portionCosts: ReadonlyMap<string, number>;
  recipeNames: ReadonlyMap<string, string>;
  target: BriefTarget;
  stockRows: readonly TablaStockRow[] | null;
  wasteAmount: number | null;
  priceChanges: readonly TablaPriceChange[] | null;
  gap: TablaGap | null;
  draftOrders: number | null;
  variance?: readonly VarianceResult[] | null;
}): DailyBrief {
  const day = briefAddDays(input.today, -1);
  const sales = briefSales(input.sales, input.portionCosts, day);
  const dishes = dishesForDay(input.sales, input.portionCosts, input.recipeNames, day, input.target);
  return {
    day,
    compareDay: briefAddDays(day, -7),
    sales,
    top: dishes.slice(0, BRIEF_TOP_DISHES),
    stock: input.stockRows ? briefStock(input.stockRows) : null,
    warnings: briefWarnings({
      sales,
      dishes,
      target: input.target,
      wasteAmount: input.wasteAmount,
      priceChanges: input.priceChanges,
      gap: input.gap,
      draftOrders: input.draftOrders,
      variance: input.variance,
    }),
  };
}
