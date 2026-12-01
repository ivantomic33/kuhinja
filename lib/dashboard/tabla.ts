/**
 * Pure helpers for the Tabla (kontrolna tabla). No I/O — the loader in
 * ./load.ts feeds them, the client renders their output.
 */
import { foodCostPercentFromPrices, lineCost, type CalcUnit } from "@/lib/calc/foodcost";
import { buildWidgetRow, sortOverTargetRows, type FoodCostWidgetRow } from "@/lib/alerts/format";
import { getEntitlements, isUnlimited, type PlanId } from "@/lib/plan/entitlements";
import { formatSaleDateDisplay } from "@/lib/pos-import/date";
import { classifyStockAlert } from "@/lib/stock/alerts";
import { formatQty } from "@/lib/stock/math";
import { belgradeDateString } from "@/lib/waste/period";
import { isOverVenueTarget, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";

// ---------------------------------------------------------------------------
// Recipes / portion cost
// ---------------------------------------------------------------------------

export type TablaRecipe = {
  id: string;
  name: string;
  portions: number;
  sellingPriceNet: number | null;
};

export type TablaRecipeItem = {
  recipeId: string;
  quantity: number;
  unit: CalcUnit;
  price: number;
  wastePercent: number;
};

/**
 * Portion cost per recipe = Σ lineCost / portions (same rule as the SQL
 * recipe_cost_snapshot). Recipes without items or portions are left out.
 */
export function computePortionCosts(
  recipes: readonly TablaRecipe[],
  items: readonly TablaRecipeItem[],
): Map<string, number> {
  const batch = new Map<string, number>();
  for (const item of items) {
    const cost = lineCost({
      quantity: item.quantity,
      quantityUnit: item.unit,
      price: item.price,
      priceUnit: item.unit,
      lossPercent: item.wastePercent,
    });
    batch.set(item.recipeId, (batch.get(item.recipeId) ?? 0) + cost);
  }
  const out = new Map<string, number>();
  for (const recipe of recipes) {
    const total = batch.get(recipe.id);
    if (total === undefined || !(recipe.portions > 0)) continue;
    out.set(recipe.id, total / recipe.portions);
  }
  return out;
}

export type AveragePortion = {
  average: number;
  count: number;
  mostExpensive: { name: string; cost: number };
} | null;

/** Mean portion cost over recipes with a computable cost (> 0). */
export function averagePortionCost(
  recipes: readonly TablaRecipe[],
  costs: ReadonlyMap<string, number>,
): AveragePortion {
  let sum = 0;
  let count = 0;
  let top: { name: string; cost: number } | null = null;
  for (const recipe of recipes) {
    const cost = costs.get(recipe.id);
    if (cost === undefined || !(cost > 0)) continue;
    sum += cost;
    count += 1;
    if (!top || cost > top.cost) top = { name: recipe.name, cost };
  }
  return count > 0 && top ? { average: sum / count, count, mostExpensive: top } : null;
}

export type OverTarget = {
  rows: FoodCostWidgetRow[];
  /** Number of recipes over the venue max (before capping the list). */
  overCount: number;
  /** True when no recipe has a net selling price yet. */
  missingSellPrices: boolean;
};

/**
 * Live over-target list: net price > 0 and food cost % above the venue max.
 * A recipe exactly at max is not over.
 */
export function overTargetRecipes(
  recipes: readonly TablaRecipe[],
  costs: ReadonlyMap<string, number>,
  target: VenueFoodCostTarget,
  cap = 4,
): OverTarget {
  const rows: FoodCostWidgetRow[] = [];
  let priced = 0;
  for (const recipe of recipes) {
    const net = recipe.sellingPriceNet ?? 0;
    if (!(net > 0)) continue;
    priced += 1;
    const cost = costs.get(recipe.id);
    if (cost === undefined) continue;
    const pct = foodCostPercentFromPrices(cost, net);
    if (!isOverVenueTarget(pct, target)) continue;
    rows.push(buildWidgetRow({
      recipeId: recipe.id,
      recipeName: recipe.name,
      portionCost: cost,
      sellingPriceNet: net,
      foodCostPct: pct,
      targetFoodCostPct: target.max,
    }));
  }
  const sorted = sortOverTargetRows(rows);
  return { rows: sorted.slice(0, cap), overCount: sorted.length, missingSellPrices: priced === 0 };
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

export type TablaStockInput = {
  name: string;
  unit: string;
  qty: number;
  min: number;
  usedToday: number;
  usedOn: string | null;
};

export type TablaStockRow = {
  name: string;
  qty: string;
  min: string;
  status: "warn" | "crit";
  gone: boolean;
  /** Remaining shifts at today's usage (null when there is no usage today). */
  remainingShifts: number | null;
  /** Level vs minimum, 0–100. */
  level: number;
};

export type TablaStock = {
  rows: TablaStockRow[];
  critCount: number;
  tracked: number;
};

/**
 * Free: only gone (qty <= 0). Starter+: crit + warn (classifyStockAlert).
 * Crit first, then warn; each group keeps lowest level first.
 */
export function summarizeStock(levels: readonly TablaStockInput[], plan: PlanId): TablaStock {
  const out: TablaStockRow[] = [];
  for (const row of levels) {
    const alert = classifyStockAlert({
      hasLevel: true,
      qty: row.qty,
      min: row.min,
      usedToday: row.usedToday,
      usedOn: row.usedOn ?? "",
    }, plan);
    if (alert.status !== "crit" && alert.status !== "warn") continue;
    const unit = row.unit;
    out.push({
      name: row.name,
      qty: `${formatQty(Math.max(0, row.qty))} ${unit}`,
      min: `${formatQty(row.min)} ${unit}`,
      status: alert.status,
      gone: alert.gone,
      remainingShifts: Number.isFinite(alert.remainingShifts) ? alert.remainingShifts : null,
      level: row.min > 0 ? Math.min(100, Math.max(0, (row.qty / row.min) * 100)) : 0,
    });
  }
  out.sort((a, b) => (a.status === b.status ? a.level - b.level : a.status === "crit" ? -1 : 1));
  return { rows: out, critCount: out.filter((row) => row.status === "crit").length, tracked: levels.length };
}

// ---------------------------------------------------------------------------
// Purchase orders
// ---------------------------------------------------------------------------

export type PoStatus = "nacrt" | "poslato" | "primljeno";

export type TablaPurchaseOrder = {
  id: string;
  number: number;
  status: PoStatus;
  supplierName: string | null;
  itemCount: number;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
};

/** Open = nacrt + poslato. primljeno is closed. */
export function openPurchaseOrders(orders: readonly Pick<TablaPurchaseOrder, "status">[]) {
  let nacrt = 0;
  let poslato = 0;
  for (const order of orders) {
    if (order.status === "nacrt") nacrt += 1;
    else if (order.status === "poslato") poslato += 1;
  }
  return { open: nacrt + poslato, nacrt, poslato };
}

/** Date shown on a PO line: created / sent / received, dd.mm.yyyy. (Belgrade). */
export function purchaseOrderDate(order: TablaPurchaseOrder): string {
  const iso = order.status === "primljeno"
    ? order.receivedAt ?? order.createdAt
    : order.status === "poslato"
      ? order.sentAt ?? order.createdAt
      : order.createdAt;
  return formatSaleDateDisplay(belgradeDateString(new Date(iso)));
}

// ---------------------------------------------------------------------------
// Price history
// ---------------------------------------------------------------------------

export type PricePoint = { ingredientId: string; price: number; recordedAt: string };

export type TablaPriceChange = {
  ingredientId: string;
  name: string;
  unit: string;
  before: number;
  now: number;
  changePct: number;
  /** Latest change, dd.mm.yyyy. */
  date: string;
};

/**
 * Compare the last price before (or the first price inside) the 30-day window
 * with the latest price. Needs a real change; largest |%| first.
 */
export function priceChanges(
  inWindow: readonly PricePoint[],
  beforeWindow: readonly PricePoint[],
  ingredients: ReadonlyMap<string, { name: string; unit: string }>,
  cap = 4,
): TablaPriceChange[] {
  const byIngredient = new Map<string, PricePoint[]>();
  for (const point of inWindow) {
    const list = byIngredient.get(point.ingredientId) ?? [];
    list.push(point);
    byIngredient.set(point.ingredientId, list);
  }
  const prior = new Map<string, PricePoint>();
  for (const point of beforeWindow) {
    const current = prior.get(point.ingredientId);
    if (!current || point.recordedAt > current.recordedAt) prior.set(point.ingredientId, point);
  }

  const out: TablaPriceChange[] = [];
  for (const [ingredientId, points] of byIngredient) {
    const meta = ingredients.get(ingredientId);
    if (!meta) continue;
    const sorted = [...points].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    const latest = sorted[sorted.length - 1]!;
    const base = prior.get(ingredientId) ?? (sorted.length > 1 ? sorted[0]! : null);
    if (!base || !(base.price > 0) || base.price === latest.price) continue;
    out.push({
      ingredientId,
      name: meta.name,
      unit: meta.unit,
      before: base.price,
      now: latest.price,
      changePct: ((latest.price - base.price) / base.price) * 100,
      date: formatSaleDateDisplay(belgradeDateString(new Date(latest.recordedAt))),
    });
  }
  out.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct) || a.name.localeCompare(b.name, "sr"));
  return out.slice(0, cap);
}

// ---------------------------------------------------------------------------
// Zahteva pažnju
// ---------------------------------------------------------------------------

export type AttentionItem =
  | { kind: "stockGone"; severity: "crit"; name: string }
  | { kind: "stockUnderShift"; severity: "crit"; name: string; qty: string; min: string }
  | { kind: "stockBelowMin"; severity: "warn"; name: string; qty: string; min: string }
  | { kind: "priceUp"; severity: "info"; change: TablaPriceChange }
  | { kind: "recipeCap"; severity: "info"; used: number; max: number };

/**
 * Items from §4.6 that do not depend on open questions, in order:
 * crit stock (all plans) → one warn stock (Starter+) → price increase (Pro+)
 * → Free recipe cap. Capped at 6 with `roles` (Team+), else 5.
 * Not built yet (open questions): worst over-target recipe (suggestion
 * target), schedule coverage, leave requests, stale nacrt PO.
 */
export function buildAttention(input: {
  plan: PlanId;
  stock: TablaStock;
  priceChanges: readonly TablaPriceChange[];
  recipeCount: number | null;
}): AttentionItem[] {
  const entitlements = getEntitlements(input.plan);
  const items: AttentionItem[] = [];
  for (const row of input.stock.rows) {
    if (row.status !== "crit") continue;
    items.push(row.gone
      ? { kind: "stockGone", severity: "crit", name: row.name }
      : { kind: "stockUnderShift", severity: "crit", name: row.name, qty: row.qty, min: row.min });
  }
  if (entitlements.stockAlerts) {
    const warn = input.stock.rows.find((row) => row.status === "warn");
    if (warn) items.push({ kind: "stockBelowMin", severity: "warn", name: warn.name, qty: warn.qty, min: warn.min });
  }
  if (entitlements.priceHistory) {
    const up = input.priceChanges.find((change) => change.changePct > 0);
    if (up) items.push({ kind: "priceUp", severity: "info", change: up });
  }
  if (!isUnlimited(entitlements.maxRecipes) && input.recipeCount !== null && input.recipeCount >= entitlements.maxRecipes) {
    items.push({ kind: "recipeCap", severity: "info", used: input.recipeCount, max: entitlements.maxRecipes });
  }
  return items.slice(0, entitlements.roles ? 6 : 5);
}
