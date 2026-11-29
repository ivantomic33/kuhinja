import { describe, expect, it } from "vitest";
import {
  aggregatePortionsByRecipe,
  previewImportDeductions,
} from "@/lib/pos-import/calc";
import type { RecipeForSale, StockRow } from "@/lib/stock/types";

const recipes: RecipeForSale[] = [
  {
    id: "soup",
    name: "Supa",
    portions: 1,
    sellingPrice: 400,
    items: [
      {
        ingredientId: "broth",
        name: "Bujon",
        unit: "l",
        quantity: 0.3,
        price: 200,
        wastePercent: 0,
      },
      {
        ingredientId: "salt",
        name: "So",
        unit: "kg",
        quantity: 0.01,
        price: 100,
        wastePercent: 0,
      },
    ],
  },
  {
    id: "bread",
    name: "Hleb",
    portions: 1,
    sellingPrice: 100,
    items: [
      {
        ingredientId: "flour",
        name: "Brašno",
        unit: "kg",
        quantity: 0.2,
        price: 80,
        wastePercent: 0,
      },
    ],
  },
];

function stock(
  partial: Partial<StockRow> & Pick<StockRow, "ingredientId" | "name" | "qty">,
): StockRow {
  return {
    id: partial.ingredientId,
    venueId: "v1",
    unit: "kg",
    min: 0,
    price: 0,
    usedToday: 0,
    usedOn: "2026-11-28",
    hasLevel: true,
    ...partial,
  };
}

describe("aggregatePortionsByRecipe", () => {
  it("sums quantities for the same recipe and drops invalid rows", () => {
    expect(
      aggregatePortionsByRecipe([
        { recipeId: "soup", quantity: 2 },
        { recipeId: "soup", quantity: 1.5 },
        { recipeId: "bread", quantity: 0 },
        { recipeId: "", quantity: 3 },
      ]),
    ).toEqual({ soup: 3.5 });
  });
});

describe("previewImportDeductions", () => {
  it("aggregates ingredient deductions and food cost", () => {
    const stockMap = new Map<string, StockRow>([
      [
        "broth",
        stock({
          ingredientId: "broth",
          name: "Bujon",
          unit: "l",
          qty: 5,
          price: 200,
        }),
      ],
      [
        "salt",
        stock({
          ingredientId: "salt",
          name: "So",
          unit: "kg",
          qty: 1,
          price: 100,
        }),
      ],
      [
        "flour",
        stock({
          ingredientId: "flour",
          name: "Brašno",
          unit: "kg",
          qty: 0.1,
          price: 80,
        }),
      ],
    ]);

    const preview = previewImportDeductions(
      recipes,
      [
        { recipeId: "soup", quantity: 2 },
        { recipeId: "bread", quantity: 1 },
      ],
      stockMap,
    );

    expect(preview.stats.recipeCount).toBe(2);
    expect(preview.stats.totalPortions).toBe(3);
    expect(preview.stats.ingredientLines).toBe(3);
    expect(preview.stats.negativeStock).toBe(1); // flour 0.1 - 0.2

    const broth = preview.deductions.find((d) => d.ingredientId === "broth");
    expect(broth).toMatchObject({
      qty: 0.6,
      before: 5,
      after: 4.4,
    });

    expect(preview.foodCost.revenue).toBe(2 * 400 + 100);
    expect(preview.foodCost.dishes[0]!.id).toBe("soup");
    expect(preview.foodCost.percent).not.toBeNull();
  });

  it("marks missing stock levels", () => {
    const preview = previewImportDeductions(
      recipes,
      [{ recipeId: "bread", quantity: 1 }],
      new Map(),
    );
    expect(preview.stats.missingStock).toBe(1);
    expect(preview.deductions[0]!.before).toBe(0);
    expect(preview.deductions[0]!.after).toBe(-0.2);
    expect(preview.stats.negativeStock).toBe(1);
  });
});
