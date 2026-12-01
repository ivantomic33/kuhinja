import { describe, expect, it } from "vitest";
import { priceChange30, buildIngredientsMeta, costShareLeader, monthLocative } from "@/lib/ingredients/meta";
import { computeRecipeStats, suggestedPrice } from "./stats";

const target = { min: 28, max: 32 };

describe("Recepti KPIs (§9.2)", () => {
  it("averages snapshot rows and counts recipes over target", () => {
    const stats = computeRecipeStats(
      [
        { portion_cost: 100, food_cost_pct: 25 },
        { portion_cost: "200", food_cost_pct: "35" },
        { portion_cost: null, food_cost_pct: null },
      ],
      target,
    );
    expect(stats).toEqual({ costed: 2, avgPortionCost: 150, avgFoodCostPct: 30, overTarget: 1 });
    expect(computeRecipeStats([], target).avgFoodCostPct).toBeNull();
  });

  it("suggests the price that puts food cost at the band middle", () => {
    expect(suggestedPrice(300, target)).toBe(1000);
    expect(suggestedPrice(0, target)).toBeNull();
  });
});

describe("Sastojci meta (§9.3)", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("computes the 30-day change from the last price before the window", () => {
    expect(priceChange30(110, [
      { price: 90, recordedAt: "2026-09-01T00:00:00Z" },
      { price: 100, recordedAt: "2026-10-20T00:00:00Z" },
      { price: 110, recordedAt: "2026-11-20T00:00:00Z" },
    ], now)).toBe(10);
    expect(priceChange30(100, [], now)).toBeNull();
    expect(priceChange30(100, [{ price: 100, recordedAt: "2026-11-25T00:00:00Z" }], now)).toBe(0);
  });

  it("builds supplier, usage and update meta", () => {
    const meta = buildIngredientsMeta({
      now,
      ingredients: [
        { id: "a", price: 10, supplierId: "s1", updatedAt: "2026-11-01T00:00:00Z" },
        { id: "b", price: 20, supplierId: "s1", updatedAt: "2026-11-05T00:00:00Z" },
        { id: "c", price: 30, supplierId: null, updatedAt: null },
      ],
      suppliers: [{ id: "s1", name: "Metro" }],
      recipeItems: [
        { ingredientId: "a", recipeId: "r1" },
        { ingredientId: "a", recipeId: "r1" },
        { ingredientId: "a", recipeId: "r2" },
      ],
      history: null,
    });
    expect(meta.byId.a).toEqual({ supplierName: "Metro", recipeCount: 2, change30: null });
    expect(meta.supplierCount).toBe(1);
    expect(meta.topSupplier).toEqual({ name: "Metro", count: 2 });
    expect(meta.pricesUpdatedAt).toBe("2026-11-05T00:00:00Z");
  });
});

describe("costShareLeader (D25)", () => {
  const recipes = [
    { id: "r1", portions: 2 },
    { id: "r2", portions: 1 },
  ];
  const items = [
    { recipeId: "r1", ingredientId: "i1", name: "Losos", quantity: 1, unit: "kg" as const, price: 2000, wastePercent: 0 },
    { recipeId: "r1", ingredientId: "i2", name: "Pirinač", quantity: 1, unit: "kg" as const, price: 200, wastePercent: 0 },
    { recipeId: "r2", ingredientId: "i2", name: "Pirinač", quantity: 1, unit: "kg" as const, price: 200, wastePercent: 0 },
  ];

  it("returns null when nothing was sold (KPI hidden)", () => {
    expect(costShareLeader({ sales: [], recipes, items })).toBeNull();
    expect(costShareLeader({ sales: [{ recipeId: "r1", portions: 0 }], recipes, items })).toBeNull();
  });

  it("weights per-portion line cost by sold portions", () => {
    // r1: 2 portions sold → losos 2000, pirinač 200; r2: 10 sold → pirinač 2000.
    const leader = costShareLeader({
      sales: [
        { recipeId: "r1", portions: 2 },
        { recipeId: "r2", portions: 10 },
      ],
      recipes,
      items,
    });
    expect(leader).toEqual({ ingredientId: "i2", name: "Pirinač", pct: 52 });
  });

  it("formats month in locative", () => {
    expect(monthLocative("2026-11-01")).toBe("novembru");
    expect(monthLocative("2026-01-15")).toBe("januaru");
  });
});
