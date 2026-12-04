import { foodCostPercentFromPrices } from "@/lib/calc/foodcost";
import { addDays, dayShort, shortDate } from "@/lib/schedule/math";
import { isOverVenueTarget, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";

/** One non-undone `recipe_sales` row (price = net unit price per portion). */
export type HeroSale = {
  recipeId: string;
  saleDate: string;
  portions: number;
  price: number;
  createdAt: string;
};

export type HeroChip = { tone: "bad" | "ok" | "info"; text: string };

export type FoodCostHero = {
  day: "today" | "yesterday";
  /** "Food cost danas · Uto 01.12." / "Food cost juče · Pon 30.11." */
  label: string;
  pct: number | null;
  cost: number;
  revenue: number;
  portions: number;
  weekPct: number | null;
  chip: HeroChip | null;
  /** Last `created_at` of that day's sales (footnote). */
  lastAt: string | null;
  saleDate: string;
};

const ppFormat = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Hero chip (D19): above → "+{d} p.p. iznad cilja", within → "U okviru cilja", below → "{d} p.p. ispod cilja". */
export function heroChip(pct: number | null, target: VenueFoodCostTarget): HeroChip | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  if (isOverVenueTarget(pct, target)) return { tone: "bad", text: `+${ppFormat.format(pct - target.max)} p.p. iznad cilja` };
  if (pct < target.min) return { tone: "info", text: `${ppFormat.format(target.min - pct)} p.p. ispod cilja` };
  return { tone: "ok", text: "U okviru cilja" };
}

function weekdayShort(day: string): string {
  return dayShort[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7] ?? "";
}

function totals(sales: readonly HeroSale[], costs: ReadonlyMap<string, number>) {
  let cost = 0;
  let revenue = 0;
  let portions = 0;
  let lastAt: string | null = null;
  for (const sale of sales) {
    const portionCost = costs.get(sale.recipeId);
    if (portionCost === undefined || !(sale.portions > 0)) continue;
    cost += portionCost * sale.portions;
    revenue += sale.price * sale.portions;
    portions += sale.portions;
    if (!lastAt || sale.createdAt > lastAt) lastAt = sale.createdAt;
  }
  const pct = revenue > 0 ? foodCostPercentFromPrices(cost, revenue) : null;
  return { cost, revenue, portions, lastAt, pct };
}

/**
 * Tabla hero (decision 7): today's sales when at least one row exists for
 * today (Belgrade), else yesterday's; null when neither day has sales.
 * Cost uses current portion costs; revenue = portions × net price.
 */
export function foodCostHero({
  sales,
  portionCosts,
  today,
  target,
}: {
  sales: readonly HeroSale[];
  portionCosts: ReadonlyMap<string, number>;
  today: string;
  target: VenueFoodCostTarget;
}): FoodCostHero | null {
  const yesterday = addDays(today, -1);
  const hasToday = sales.some((sale) => sale.saleDate === today);
  const day = hasToday ? today : yesterday;
  const daySales = sales.filter((sale) => sale.saleDate === day);
  if (daySales.length === 0) return null;
  const dayTotals = totals(daySales, portionCosts);
  const weekFrom = addDays(day, -6);
  const week = totals(sales.filter((sale) => sale.saleDate >= weekFrom && sale.saleDate <= day), portionCosts);
  return {
    day: hasToday ? "today" : "yesterday",
    label: `Food cost ${hasToday ? "danas" : "juče"} · ${weekdayShort(day)} ${shortDate(day)}`,
    pct: dayTotals.pct,
    cost: dayTotals.cost,
    revenue: dayTotals.revenue,
    portions: dayTotals.portions,
    weekPct: week.pct,
    chip: heroChip(dayTotals.pct, target),
    lastAt: dayTotals.lastAt,
    saleDate: day,
  };
}

export type FoodCostDay = {
  day: string;
  /** "Ut" … / "Juče" / "Danas" (7 days) or "dd.mm." (30/90 days). */
  label: string;
  cost: number;
  revenue: number;
  pct: number | null;
  /** The hero's day (drawn in the accent colour). */
  current: boolean;
};

export type FoodCostSeries = {
  days: FoodCostDay[];
  cost: number;
  revenue: number;
  pct: number | null;
  /** False when no day in the window has sales (empty state inside the card). */
  hasSales: boolean;
};

const chartWeekday = ["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"];

/**
 * Tabla chart "Trošak namirnica i food cost": one bar (ingredient cost) and
 * one line point (food cost %) per day, ending at the hero day (today when
 * today has sales, else yesterday — same rule as the hero).
 */
export function foodCostSeries({
  sales,
  portionCosts,
  today,
  days,
}: {
  sales: readonly HeroSale[];
  portionCosts: ReadonlyMap<string, number>;
  today: string;
  days: 7 | 30 | 90;
}): FoodCostSeries {
  const hasToday = sales.some((sale) => sale.saleDate === today);
  const end = hasToday ? today : addDays(today, -1);
  const byDay = new Map<string, HeroSale[]>();
  for (const sale of sales) {
    const list = byDay.get(sale.saleDate);
    if (list) list.push(sale);
    else byDay.set(sale.saleDate, [sale]);
  }
  const rows: FoodCostDay[] = [];
  let cost = 0;
  let revenue = 0;
  for (let index = days - 1; index >= 0; index -= 1) {
    const day = addDays(end, -index);
    const dayTotals = totals(byDay.get(day) ?? [], portionCosts);
    cost += dayTotals.cost;
    revenue += dayTotals.revenue;
    const current = index === 0;
    const label = days === 7
      ? current
        ? hasToday ? "Danas" : "Juče"
        : chartWeekday[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7] ?? ""
      : shortDate(day);
    rows.push({ day, label, cost: dayTotals.cost, revenue: dayTotals.revenue, pct: dayTotals.pct, current });
  }
  return {
    days: rows,
    cost,
    revenue,
    pct: revenue > 0 ? foodCostPercentFromPrices(cost, revenue) : null,
    hasSales: rows.some((row) => row.revenue > 0 || row.cost > 0),
  };
}
