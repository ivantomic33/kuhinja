import { describe, expect, it } from "vitest";
import {
  averagePortionCost,
  buildAttention,
  computePortionCosts,
  openPurchaseOrders,
  overTargetRecipes,
  priceChanges,
  summarizeStock,
  type TablaRecipe,
} from "./tabla";

const recipes: TablaRecipe[] = [
  { id: "a", name: "Pljeskavica", portions: 2, sellingPriceNet: 1000 },
  { id: "b", name: "Supa", portions: 1, sellingPriceNet: 400 },
  { id: "c", name: "Bez cene", portions: 1, sellingPriceNet: null },
  { id: "d", name: "Bez stavki", portions: 1, sellingPriceNet: 300 },
];
const costs = computePortionCosts(recipes, [
  { recipeId: "a", quantity: 1, unit: "kg", price: 640, wastePercent: 0 },
  { recipeId: "a", quantity: 0.5, unit: "kg", price: 0, wastePercent: 0 },
  { recipeId: "b", quantity: 1, unit: "kg", price: 128, wastePercent: 0 },
  { recipeId: "c", quantity: 1, unit: "kg", price: 100, wastePercent: 0 },
]);

describe("portion costs", () => {
  it("divides batch cost by portions and skips recipes without items", () => {
    expect(Object.fromEntries(costs)).toEqual({ a: 320, b: 128, c: 100 });
  });

  it("averages computable portion costs and names the most expensive", () => {
    expect(averagePortionCost(recipes, costs)).toEqual({
      average: (320 + 128 + 100) / 3,
      count: 3,
      mostExpensive: { name: "Pljeskavica", cost: 320 },
    });
    expect(averagePortionCost(recipes, new Map())).toBeNull();
  });
});

describe("over-target recipes", () => {
  it("uses the venue max on the net price; exactly at max is not over", () => {
    const over = overTargetRecipes(recipes, costs, { min: 28, max: 32 });
    // a = 32% (at max, not over), b = 32% ... use a tighter band below.
    expect(over.rows).toEqual([]);
    const tight = overTargetRecipes(recipes, costs, { min: 20, max: 31 });
    expect(tight.rows.map((row) => row.recipeName)).toEqual(["Pljeskavica", "Supa"]);
    expect(tight.overCount).toBe(2);
    expect(tight.missingSellPrices).toBe(false);
    expect(tight.rows[0]).toMatchObject({ portionCost: 320, sellingPriceNet: 1000, foodCostPct: 32, targetFoodCostPct: 31 });
  });

  it("flags when no recipe has a net price", () => {
    const unpriced = recipes.map((recipe) => ({ ...recipe, sellingPriceNet: null }));
    expect(overTargetRecipes(unpriced, costs, { min: 28, max: 32 }).missingSellPrices).toBe(true);
  });
});

describe("stock summary", () => {
  const levels = [
    { name: "Parmezan", unit: "kg", qty: 0, min: 0.5, usedToday: 0, usedOn: null },
    { name: "Kajmak", unit: "kg", qty: 1.4, min: 3, usedToday: 0, usedOn: null },
    { name: "Brašno", unit: "kg", qty: 20, min: 5, usedToday: 0, usedOn: null },
  ];

  it("shows only gone rows on Free", () => {
    const stock = summarizeStock(levels, "free");
    expect(stock.rows.map((row) => row.name)).toEqual(["Parmezan"]);
    expect(stock.tracked).toBe(3);
  });

  it("shows crit first, then warn, on Starter+", () => {
    const stock = summarizeStock(levels, "starter");
    expect(stock.rows.map((row) => [row.name, row.status])).toEqual([["Parmezan", "crit"], ["Kajmak", "warn"]]);
    expect(stock.critCount).toBe(1);
    expect(stock.rows[0]).toMatchObject({ gone: true, remainingShifts: null });
  });
});

describe("purchase orders and prices", () => {
  it("counts nacrt + poslato as open", () => {
    expect(openPurchaseOrders([{ status: "nacrt" }, { status: "poslato" }, { status: "primljeno" }, { status: "nacrt" }]))
      .toEqual({ open: 3, nacrt: 2, poslato: 1 });
  });

  it("compares the last price before the window with the latest one", () => {
    const meta = new Map([["k", { name: "Kajmak", unit: "kg" }], ["s", { name: "Ulje", unit: "l" }], ["x", { name: "Isto", unit: "kg" }]]);
    const changes = priceChanges(
      [
        { ingredientId: "k", price: 1300, recordedAt: "2026-11-27T10:00:00Z" },
        { ingredientId: "s", price: 270, recordedAt: "2026-11-10T10:00:00Z" },
        { ingredientId: "s", price: 250, recordedAt: "2026-11-20T10:00:00Z" },
        { ingredientId: "x", price: 100, recordedAt: "2026-11-20T10:00:00Z" },
        { ingredientId: "unknown", price: 1, recordedAt: "2026-11-20T10:00:00Z" },
      ],
      [
        { ingredientId: "k", price: 1100, recordedAt: "2026-09-01T10:00:00Z" },
        { ingredientId: "k", price: 1200, recordedAt: "2026-10-20T10:00:00Z" },
        { ingredientId: "x", price: 100, recordedAt: "2026-10-01T10:00:00Z" },
      ],
      meta,
    );
    expect(changes.map((change) => [change.name, change.before, change.now])).toEqual([["Kajmak", 1200, 1300], ["Ulje", 270, 250]]);
    expect(changes[0]?.changePct).toBeCloseTo(8.33, 2);
    expect(changes[0]?.date).toBe("27.11.2026.");
  });
});

describe("attention", () => {
  const stock = summarizeStock([
    { name: "Lepinja", unit: "kom", qty: 18, min: 60, usedToday: 40, usedOn: "2026-11-30" },
    { name: "Parmezan", unit: "kg", qty: 0, min: 0.5, usedToday: 0, usedOn: null },
    { name: "Kajmak", unit: "kg", qty: 1.4, min: 3, usedToday: 0, usedOn: null },
  ], "pro");
  const up = { ingredientId: "k", name: "Kajmak", unit: "kg", before: 1200, now: 1300, changePct: 8.3, date: "27.11.2026." };

  it("orders crit stock, one warn, price increase; Free adds the recipe cap", () => {
    const pro = buildAttention({ plan: "pro", stock, priceChanges: [up], recipeCount: 12 });
    expect(pro.map((item) => item.kind)).toContain("priceUp");
    expect(pro.filter((item) => item.severity === "warn")).toHaveLength(1);
    expect(pro.at(-1)?.kind).toBe("priceUp");

    const free = buildAttention({ plan: "free", stock: summarizeStock([
      { name: "Parmezan", unit: "kg", qty: 0, min: 0.5, usedToday: 0, usedOn: null },
    ], "free"), priceChanges: [up], recipeCount: 5 });
    expect(free.map((item) => item.kind)).toEqual(["stockGone", "recipeCap"]);
  });

  it("caps the list at 5 (6 with roles)", () => {
    const many = summarizeStock(Array.from({ length: 8 }, (_, index) => (
      { name: `S${index}`, unit: "kg", qty: 0, min: 1, usedToday: 0, usedOn: null }
    )), "pro");
    expect(buildAttention({ plan: "pro", stock: many, priceChanges: [], recipeCount: 1 })).toHaveLength(5);
    expect(buildAttention({ plan: "team", stock: many, priceChanges: [], recipeCount: 1 })).toHaveLength(6);
  });
});
