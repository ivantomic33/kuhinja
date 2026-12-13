/**
 * Sample figures shown on the landing page. Every place that renders them
 * carries the "Primer podataka" label — they are not real customer data.
 * Portion cost = sum of `cost`; food cost = portion cost / sale price.
 */
export const demoRecipe = {
  name: "Karađorđeva šnicla",
  salePrice: 1190,
  ingredients: [
    { name: "Svinjski file", qty: "0,18 kg", price: "1.490 din/kg", cost: 268.2 },
    { name: "Kajmak", qty: "0,04 kg", price: "1.280 din/kg", cost: 51.2 },
    { name: "Jaja", qty: "1 kom", price: "28 din/kom", cost: 28 },
    { name: "Prezle", qty: "0,05 kg", price: "220 din/kg", cost: 11 },
    { name: "Suncokretovo ulje", qty: "0,025 l", price: "240 din/l", cost: 6 },
  ],
} as const;

export const demoPortionCost = demoRecipe.ingredients.reduce((sum, item) => sum + item.cost, 0);
export const demoFoodCostPct = (demoPortionCost / demoRecipe.salePrice) * 100;
export const demoMargin = demoRecipe.salePrice - demoPortionCost;

/** Weekly food cost % (sample trend for the hero mini chart). */
export const demoFoodCostTrend = [33.8, 32.9, 32.1, 31.4, 31, 30.6] as const;

export const demoStock = [
  { name: "Paradajz", status: "Nestalo", tone: "danger" },
  { name: "Piletina", status: "Kritično", tone: "warning" },
  { name: "Krompir", status: "OK", tone: "ok" },
] as const;

export const demoShifts = [
  { name: "Marko", time: "07–15", role: "Jutro" },
  { name: "Jelena", time: "15–23", role: "Popodne" },
] as const;

const din = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const formatDemoDin = (value: number) => din.format(value);
export const formatDemoPct = (value: number) => `${pct.format(value)}%`;
