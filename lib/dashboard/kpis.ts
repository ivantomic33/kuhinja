/** One non-undone `recipe_sales` row (same shape as HeroSale; kept local so this file has no alias imports). */
export type KpiSale = { recipeId: string; saleDate: string; portions: number; price: number };

/** Daily values (oldest first) plus the last-7 and previous-7 totals. */
export type KpiSeries = { values: number[]; current: number; previous: number };

export type SalesKpis = {
  /** Last day of the window: today when today has sales, else yesterday (same rule as the hero/chart). */
  end: string;
  hasSales: boolean;
  /** All sales: portions × net price. */
  revenue: KpiSeries;
  /** Ingredient cost of sales whose recipe has a known portion cost. */
  cost: KpiSeries;
  /** Revenue − ingredient cost, over sales with a known portion cost only. */
  margin: KpiSeries;
  /** Food cost % per day / per 7-day block; null when that period has no costed revenue. */
  pct: { values: (number | null)[]; current: number | null; previous: number | null };
  /** Share (0–1) of this week's revenue that has a known portion cost; null without revenue. */
  coverage: number | null;
};

function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const series = (values: number[]): KpiSeries => ({ values, current: sum(values.slice(-7)), previous: sum(values.slice(0, -7)) });
const percent = (cost: number, revenue: number) => (revenue > 0 ? (cost / revenue) * 100 : null);

/** Tabla KPI row: 14 days ending at the hero day, split into this week vs the week before. */
export function salesKpis({ sales, portionCosts, today }: {
  sales: readonly KpiSale[];
  portionCosts: ReadonlyMap<string, number>;
  today: string;
}): SalesKpis {
  const end = sales.some((sale) => sale.saleDate === today) ? today : addDays(today, -1);
  const start = addDays(end, -13);
  const index = new Map(Array.from({ length: 14 }, (_, offset) => [addDays(start, offset), offset]));
  const revenue = new Array<number>(14).fill(0);
  const cost = new Array<number>(14).fill(0);
  const costedRevenue = new Array<number>(14).fill(0);
  for (const sale of sales) {
    const slot = index.get(sale.saleDate);
    if (slot === undefined || !(sale.portions > 0)) continue;
    const amount = sale.price * sale.portions;
    revenue[slot] += amount;
    const portionCost = portionCosts.get(sale.recipeId);
    if (portionCost === undefined) continue;
    cost[slot] += portionCost * sale.portions;
    costedRevenue[slot] += amount;
  }
  const margin = costedRevenue.map((value, slot) => value - cost[slot]!);
  const costed = series(costedRevenue);
  const revenueSeries = series(revenue);
  const costSeries = series(cost);
  return {
    end,
    hasSales: revenue.some((value) => value > 0) || cost.some((value) => value > 0),
    revenue: revenueSeries,
    cost: costSeries,
    margin: series(margin),
    pct: {
      values: costedRevenue.map((value, slot) => percent(cost[slot]!, value)),
      current: percent(costSeries.current, costed.current),
      previous: percent(costSeries.previous, costed.previous),
    },
    coverage: revenueSeries.current > 0 ? costed.current / revenueSeries.current : null,
  };
}

/** Relative change in % (null when there is no previous value to compare with). */
export function changePct(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}
