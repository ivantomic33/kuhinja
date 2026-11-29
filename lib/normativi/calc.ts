/**
 * Pure accounting-norm math shared by UI preview and PDF/XLSX export.
 *
 * per portion neto = recipe quantity ÷ portions
 * bruto = neto ÷ (1 − škart/100)
 * utrošak = bruto × sold portions
 * decimals: 3 for kg/l (and g/ml after normalize), 0 for kom/pak
 */

import type { CalcUnit } from "@/lib/calc/foodcost";
import { normalizeQuantity, portionCost } from "@/lib/calc/foodcost";

export type NormUnit = CalcUnit;

export type NormIngredientInput = {
  ingredientId: string;
  name: string;
  /** Quantity for the whole recipe (all portions). */
  quantity: number;
  unit: NormUnit;
  wastePercent: number;
  /** Purchase price per unit (same unit family). */
  price: number;
};

export type NormLine = {
  ingredientId: string;
  name: string;
  /** Display / accounting unit (g→kg, ml→l). */
  unit: NormUnit;
  /** Net quantity per 1 portion in `unit`. */
  net: number;
  wastePercent: number;
  /** Gross (with waste) quantity per 1 portion in `unit`. */
  gross: number;
  /** Gross × sold portions (0 when sales off / sold = 0). */
  usage: number;
  /** usage × price (price normalized to display unit). */
  usageValue: number;
};

export type NormRecipeInput = {
  id: string;
  name: string;
  portions: number;
  sellingPrice: number;
  items: readonly NormIngredientInput[];
};

export type NormRecipeResult = {
  id: string;
  name: string;
  portions: number;
  sellingPrice: number;
  sold: number;
  portionCost: number;
  lines: NormLine[];
  usageValue: number;
};

/** Round quantity for display/export by unit family. */
export function roundNormQty(value: number, unit: NormUnit): number {
  if (!Number.isFinite(value)) return 0;
  const digits = unitDecimals(unit);
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function unitDecimals(unit: NormUnit): number {
  switch (unit) {
    case "kom":
    case "pak":
      return 0;
    case "g":
    case "kg":
    case "ml":
    case "l":
    default:
      return 3;
  }
}

/** Prefer kg/l for mass/volume on accountant exports. */
export function displayUnit(unit: NormUnit): NormUnit {
  if (unit === "g") return "kg";
  if (unit === "ml") return "l";
  return unit;
}

/**
 * bruto = neto ÷ (1 − škart/100)
 * Returns neto when waste is invalid or ≥ 100.
 */
export function grossFromNet(net: number, wastePercent: number): number {
  if (!Number.isFinite(net) || net === 0) return 0;
  if (!Number.isFinite(wastePercent) || wastePercent < 0 || wastePercent >= 100) {
    return net;
  }
  return net / (1 - wastePercent / 100);
}

export function perPortionNet(
  recipeQuantity: number,
  recipePortions: number,
): number {
  const portions = Number.isFinite(recipePortions) && recipePortions > 0
    ? recipePortions
    : 1;
  if (!Number.isFinite(recipeQuantity)) return 0;
  return recipeQuantity / portions;
}

export function buildNormLine(
  item: NormIngredientInput,
  recipePortions: number,
  sold: number,
  includeSales: boolean,
): NormLine {
  const unit = displayUnit(item.unit);
  const rawNet = perPortionNet(item.quantity, recipePortions);
  const netInDisplay =
    item.unit === unit
      ? rawNet
      : normalizeQuantity(rawNet, item.unit, unit);
  const net = roundNormQty(
    Number.isFinite(netInDisplay) ? netInDisplay : 0,
    unit,
  );
  // Round bruto first, then scale by sold portions (accountant display order).
  const gross = roundNormQty(grossFromNet(net, item.wastePercent), unit);
  const soldSafe =
    includeSales && Number.isFinite(sold) && sold > 0 ? sold : 0;
  const usage = roundNormQty(gross * soldSafe, unit);

  // Price is stored per ingredient.unit — convert to display unit.
  let pricePerDisplay = item.price;
  if (item.unit !== unit && Number.isFinite(item.price)) {
    const oneDisplayInSource = normalizeQuantity(1, unit, item.unit);
    if (Number.isFinite(oneDisplayInSource) && oneDisplayInSource > 0) {
      pricePerDisplay = item.price * oneDisplayInSource;
    }
  }
  const usageValue = usage * (Number.isFinite(pricePerDisplay) ? pricePerDisplay : 0);

  return {
    ingredientId: item.ingredientId,
    name: item.name,
    unit,
    net,
    wastePercent: Number.isFinite(item.wastePercent) ? item.wastePercent : 0,
    gross,
    usage,
    usageValue,
  };
}

export function buildNormRecipe(
  recipe: NormRecipeInput,
  sold: number,
  includeSales: boolean,
): NormRecipeResult {
  const portions =
    Number.isFinite(recipe.portions) && recipe.portions > 0
      ? recipe.portions
      : 1;
  const soldSafe = Number.isFinite(sold) && sold > 0 ? sold : 0;
  const lines = recipe.items.map((item) =>
    buildNormLine(item, portions, soldSafe, includeSales),
  );
  const cost = portionCost(
    recipe.items.map((item) => ({
      quantity: perPortionNet(item.quantity, portions),
      quantityUnit: item.unit,
      price: item.price,
      priceUnit: item.unit,
      lossPercent: item.wastePercent,
    })),
  );
  const usageValue = includeSales
    ? lines.reduce((sum, line) => sum + line.usageValue, 0)
    : 0;

  return {
    id: recipe.id,
    name: recipe.name,
    portions,
    sellingPrice: Number.isFinite(recipe.sellingPrice) ? recipe.sellingPrice : 0,
    sold: includeSales ? soldSafe : 0,
    portionCost: cost,
    lines,
    usageValue,
  };
}

export type NormSummary = {
  dishCount: number;
  portionCount: number;
  usageValue: number;
};

export function summarizeNorms(
  recipes: readonly NormRecipeResult[],
  includeSales: boolean,
): NormSummary {
  return {
    dishCount: recipes.length,
    portionCount: includeSales
      ? recipes.reduce((sum, row) => sum + row.sold, 0)
      : 0,
    usageValue: includeSales
      ? recipes.reduce((sum, row) => sum + row.usageValue, 0)
      : 0,
  };
}

/** Serbian decimal formatting for tables (comma). */
export function formatNormNumber(
  value: number,
  unit: NormUnit,
  empty = "—",
): string {
  if (!Number.isFinite(value)) return empty;
  const digits = unitDecimals(unit);
  return value.toLocaleString("sr-Latn", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatMoneyRsd(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("sr-Latn", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
