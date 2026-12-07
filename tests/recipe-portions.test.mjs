import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

// Recipe quantities are for the whole recipe (recipe.portions portions).
const { calculateFoodCost } = loadTs("lib/calc/foodcost.ts");
const { getRecipeFoodCost } = loadTs("lib/calc/recipe-food-cost.ts");
const { previewSaleDeductions } = loadTs("lib/stock/math.ts");
const { summarizeSaleFoodCost } = loadTs("lib/stock/saleFoodCost.ts");
const { previewImportDeductions } = loadTs("lib/pos-import/calc.ts");

// 10 portions of goulash: 2 kg meat at 1000 din/kg = 2000 din → 200 din per portion.
const line = { quantity: 2, quantityUnit: "kg", price: 1000, priceUnit: "kg", lossPercent: 0 };
const recipe = {
  id: "r1",
  name: "Gulaš",
  portions: 10,
  sellingPrice: 800,
  items: [{ ingredientId: "i1", name: "Meso", unit: "kg", quantity: 2, price: 1000, wastePercent: 0 }],
};
const stock = new Map([["i1", { ingredientId: "i1", name: "Meso", unit: "kg", qty: 50, price: 1000 }]]);

test("calculator: portion cost divides the batch by recipe portions", () => {
  const result = calculateFoodCost({ lines: [line], mode: "target_food_cost", percent: 25, vatPercent: 20, portions: 10 });
  assert.equal(result.portionCost, 200);
  assert.equal(result.netPrice, 800);
  assert.deepEqual(result.lineCosts, [2000]);
  assert.equal(calculateFoodCost({ lines: [line], mode: "target_food_cost", percent: 25, vatPercent: 20 }).portionCost, 2000);
});

test("recipe list: food cost per portion", () => {
  const cost = getRecipeFoodCost([{ ...line, id: "i1", name: "Meso" }], 800, true, 10);
  assert.equal(cost.amount, 200);
  assert.equal(cost.percent, 25);
  assert.equal(cost.insight.ingredients[0].cost, 200);
});

test("sale: 5 sold portions deduct half the batch, not 5 batches", () => {
  const [deduction] = previewSaleDeductions([recipe], { r1: 5 }, stock);
  assert.equal(deduction.qty, 1);
  const report = summarizeSaleFoodCost([recipe], { r1: 5 });
  assert.equal(report.cost, 1000);
  assert.equal(report.revenue, 4000);
});

test("POS import preview: same per-portion deduction and cost", () => {
  const preview = previewImportDeductions([recipe], [{ recipeId: "r1", quantity: 5 }], stock);
  assert.equal(preview.deductions[0].qty, 1);
  assert.equal(preview.foodCost.cost, 1000);
});

test("POS import SQL divides recipe_items.quantity by recipes.portions", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20270124120000_recipe_batch_portions.sql", import.meta.url), "utf8");
  assert.match(sql, /ri\.quantity \/ r\.portions as quantity/);
  assert.match(sql, /before insert or update of selling_price on public\.recipes/);
});
