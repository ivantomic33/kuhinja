import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

const { planRecipeImport, detectRecipeImportColumns } = loadTs("lib/recipes/excel-import.ts");

const ingredients = [
  { id: "flour", name: "Brašno T-500", unit: "kg" },
  { id: "milk", name: "Mleko", unit: "l" },
  { id: "egg", name: "Jaja", unit: "kom" },
];
const headers = ["Recept", "Porcije", "Sastojak", "Količina", "JM", "Prodajna cena"];
const plan = (records, extra = {}) =>
  planRecipeImport({ headers, records, ingredients, existingRecipes: [], remaining: Infinity, ...extra });

test("headers are matched without diacritics or case; Recept/Porcije/Sastojak/Količina are required", () => {
  assert.deepEqual(detectRecipeImportColumns(["sastojak", "KOLICINA", "recept", "porcije"]), {
    recipe: 2, portions: 3, ingredient: 0, quantity: 1, unit: null, price: null,
  });
  assert.equal(detectRecipeImportColumns(["Recept", "Sastojak", "Količina"]), null);
  assert.deepEqual(plan([]), { error: "NO_ROWS" });
});

test("rows group by recipe name, empty name continues the recipe above, units convert to the ingredient unit", () => {
  const result = plan([
    ["Palačinke", "10", "brašno t-500", "500", "g", "250"],
    ["", "", "Mleko", "0,75", "", ""],
    ["Palačinke", "", "Jaja", "4", "kom", ""],
    ["Omlet", "1", "Jaja", "3", "", "1.200,50"],
  ]);
  assert.equal(result.recipes.length, 2);
  const [pancakes, omelette] = result.recipes;
  assert.equal(pancakes.status, "novo");
  assert.equal(pancakes.portions, 10);
  assert.equal(pancakes.sellingPrice, 250);
  assert.deepEqual(pancakes.items, [
    { ingredient_id: "flour", quantity: 0.5 },
    { ingredient_id: "milk", quantity: 0.75 },
    { ingredient_id: "egg", quantity: 4 },
  ]);
  assert.equal(pancakes.lines[0].ingredient, "Brašno T-500");
  assert.equal(omelette.sellingPrice, 1200.5);
  assert.deepEqual(result.counts, { novo: 2, postoji: 0, greska: 0, limit: 0 });
});

test("unknown ingredient, bad unit and duplicate are row errors that block only their recipe", () => {
  const result = plan([
    ["Supa", "4", "Šargarepa", "200", "g", ""],
    ["Supa", "", "Mleko", "200", "g", ""],
    ["Supa", "", "Jaja", "2", "kom", ""],
    ["Supa", "", "Jaja", "1", "kom", ""],
    ["Omlet", "1", "Jaja", "3", "kom", ""],
  ]);
  const [soup, omelette] = result.recipes;
  assert.equal(soup.status, "greska");
  assert.match(soup.lines[0].error, /Šargarepa.*ne postoji/);
  assert.match(soup.lines[1].error, /ne ide uz sastojak/);
  assert.equal(soup.lines[2].error, undefined);
  assert.match(soup.lines[3].error, /ponavlja/);
  assert.equal(result.lineErrors, 3);
  assert.equal(omelette.status, "novo");
});

test("missing or conflicting portions, existing recipes and the plan limit", () => {
  const noPortions = plan([["Omlet", "", "Jaja", "3", "", ""]]);
  assert.match(noPortions.recipes[0].error, /porcija je obavezan/);
  const conflict = plan([["Omlet", "1", "Jaja", "3", "", ""], ["Omlet", "2", "Mleko", "0,1", "", ""]]);
  assert.match(conflict.recipes[0].error, /Različit broj porcija/);

  const rows = [["Omlet", "1", "Jaja", "3", "", ""], ["Palačinke", "10", "Mleko", "1", "", ""], ["Kajgana", "1", "Jaja", "2", "", ""]];
  const limited = plan(rows, { existingRecipes: ["omlet"], remaining: 1 });
  assert.deepEqual(limited.recipes.map((r) => r.status), ["postoji", "novo", "limit"]);
});
