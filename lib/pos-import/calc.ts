import { foodCostPercentFromPrices, perPortion, portionCost } from "@/lib/calc/foodcost";
import type { SaleDeductionLine, RecipeForSale, StockRow } from "@/lib/stock/types";

export type PosImportMatchedSale = {
  recipeId: string;
  /** Sold portions from the POS row (may be fractional). */
  quantity: number;
};

export type PosImportDishCost = {
  id: string;
  name: string;
  portions: number;
  cost: number;
  revenue: number;
  percent: number | null;
  share: number;
};

export type PosImportFoodCost = {
  cost: number;
  revenue: number;
  percent: number | null;
  dishes: PosImportDishCost[];
};

export type PosImportPreview = {
  portionsByRecipe: Record<string, number>;
  deductions: SaleDeductionLine[];
  foodCost: PosImportFoodCost;
  stats: {
    recipeCount: number;
    totalPortions: number;
    ingredientLines: number;
    negativeStock: number;
    missingStock: number;
    deductionValue: number;
  };
};

/** Sum sold quantities per recipe id. */
export function aggregatePortionsByRecipe(
  matches: readonly PosImportMatchedSale[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of matches) {
    if (!row.recipeId) continue;
    const qty = Number(row.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    out[row.recipeId] = (out[row.recipeId] ?? 0) + qty;
  }
  return out;
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Preview stock deductions + food cost for matched POS lines.
 * Does not write to the database (phase 10).
 */
export function previewImportDeductions(
  recipes: readonly RecipeForSale[],
  matches: readonly PosImportMatchedSale[],
  stockByIngredient: ReadonlyMap<string, StockRow>,
): PosImportPreview {
  const portionsByRecipe = aggregatePortionsByRecipe(matches);
  const recipesById = new Map(recipes.map((r) => [r.id, r]));

  const acc = new Map<
    string,
    { name: string; unit: StockRow["unit"]; qty: number; unitCost: number }
  >();

  let foodCostTotal = 0;
  let foodRevenueTotal = 0;
  const dishes: Omit<PosImportDishCost, "share">[] = [];

  for (const [recipeId, portionsRaw] of Object.entries(portionsByRecipe)) {
    const recipe = recipesById.get(recipeId);
    if (!recipe) continue;
    const portions = roundQty(portionsRaw);
    if (portions <= 0) continue;

    for (const item of recipe.items) {
      // Item quantities are for the whole recipe (recipe.portions portions).
      const add = roundQty(perPortion(item.quantity, recipe.portions) * portions);
      if (add <= 0) continue;
      const stock = stockByIngredient.get(item.ingredientId);
      const existing = acc.get(item.ingredientId);
      if (existing) {
        existing.qty = roundQty(existing.qty + add);
      } else {
        acc.set(item.ingredientId, {
          name: item.name,
          unit: item.unit,
          qty: add,
          unitCost: stock?.price ?? item.price ?? 0,
        });
      }
    }

    const unitPortionCost = perPortion(portionCost(
      recipe.items.map((item) => ({
        quantity: item.quantity,
        quantityUnit: item.unit,
        price: item.price,
        priceUnit: item.unit,
        lossPercent: item.wastePercent,
      })),
    ), recipe.portions);
    const dishCost = unitPortionCost * portions;
    const dishRevenue = (recipe.sellingPrice || 0) * portions;
    foodCostTotal += dishCost;
    foodRevenueTotal += dishRevenue;
    dishes.push({
      id: recipe.id,
      name: recipe.name,
      portions,
      cost: dishCost,
      revenue: dishRevenue,
      percent:
        dishRevenue > 0
          ? foodCostPercentFromPrices(dishCost, dishRevenue)
          : null,
    });
  }

  const deductions: SaleDeductionLine[] = [];
  let negativeStock = 0;
  let missingStock = 0;
  let deductionValue = 0;

  for (const [ingredientId, row] of acc) {
    const stock = stockByIngredient.get(ingredientId);
    const hasLevel = Boolean(stock?.hasLevel);
    const before = hasLevel ? stock!.qty : 0;
    if (!hasLevel) missingStock += 1;
    const after = before - row.qty;
    if (after < 0) negativeStock += 1;
    deductionValue += row.qty * (row.unitCost || 0);
    deductions.push({
      ingredientId,
      name: row.name,
      unit: row.unit,
      qty: row.qty,
      before,
      after,
      unitCost: row.unitCost,
    });
  }

  deductions.sort((a, b) => a.name.localeCompare(b.name, "sr"));

  const foodCost: PosImportFoodCost = {
    cost: foodCostTotal,
    revenue: foodRevenueTotal,
    percent:
      foodRevenueTotal > 0
        ? foodCostPercentFromPrices(foodCostTotal, foodRevenueTotal)
        : null,
    dishes: dishes
      .sort((a, b) => b.cost - a.cost)
      .map((dish) => ({
        ...dish,
        share:
          foodCostTotal > 0
            ? foodCostPercentFromPrices(dish.cost, foodCostTotal)
            : 0,
      })),
  };

  let totalPortions = 0;
  for (const q of Object.values(portionsByRecipe)) totalPortions += q;

  return {
    portionsByRecipe,
    deductions,
    foodCost,
    stats: {
      recipeCount: foodCost.dishes.length,
      totalPortions: roundQty(totalPortions),
      ingredientLines: deductions.length,
      negativeStock,
      missingStock,
      deductionValue,
    },
  };
}
