import assert from "node:assert/strict";
import test from "node:test";
import { parseMenuAllergenTotals } from "../lib/allergens/menu.ts";

test("parses recipes with their allergen totals", () => {
  const recipes = parseMenuAllergenTotals([
    { id: "r1", name: "Pica", totals: [{ code: "gluten", presence: "contains" }, { code: "mleko", presence: "trace" }] },
    { id: "r2", name: "Salata", totals: [] },
  ]);
  assert.deepEqual(recipes, [
    { id: "r1", name: "Pica", totals: { gluten: "contains", mleko: "trace" } },
    { id: "r2", name: "Salata", totals: {} },
  ]);
});

test("contains wins over trace for the same allergen", () => {
  const [recipe] = parseMenuAllergenTotals([
    { id: "r1", name: "Hleb", totals: [{ code: "susam", presence: "contains" }, { code: "susam", presence: "trace" }] },
  ]);
  assert.deepEqual(recipe.totals, { susam: "contains" });
});

test("skips malformed rows, unknown codes and presences", () => {
  const recipes = parseMenuAllergenTotals([
    null,
    { id: 1, name: "Bez id-a" },
    { id: "r1", name: "Supa", totals: [{ code: "nepoznat", presence: "contains" }, { code: "celer", presence: "maybe" }, "x"] },
    { id: "r2", name: "Bez totals" },
  ]);
  assert.deepEqual(recipes, [
    { id: "r1", name: "Supa", totals: {} },
    { id: "r2", name: "Bez totals", totals: {} },
  ]);
  assert.deepEqual(parseMenuAllergenTotals(null), []);
  assert.deepEqual(parseMenuAllergenTotals({}), []);
});
