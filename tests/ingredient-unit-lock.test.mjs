import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

// QA-001: recipe_items/stock_levels hold quantities in the ingredient's unit, so the unit must not change under them.
test("migration blocks unit changes while recipes or stock depend on the ingredient", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20270131120000_ingredient_unit_lock.sql", import.meta.url), "utf8");
  assert.match(sql, /before update of unit on public\.ingredients/);
  assert.match(sql, /new\.unit is distinct from old\.unit/);
  assert.match(sql, /from public\.recipe_items ri where ri\.ingredient_id = old\.id/);
  assert.match(sql, /from public\.stock_levels sl where sl\.ingredient_id = old\.id and sl\.qty <> 0/);
  assert.match(sql, /raise exception 'UNIT_IN_USE'/);
  assert.match(sql, /set search_path = ''/);
});

test("versioned ingredient update maps UNIT_IN_USE to a validation error", async () => {
  const { updateIngredientVersionedAction } = loadTs("lib/domain/versioned-update.ts");
  const chain = {
    update: () => chain,
    eq: () => chain,
    select: () => chain,
    maybeSingle: async () => ({ data: null, error: { code: "P0001", message: "UNIT_IN_USE" } }),
  };
  const auth = { supabase: { from: () => chain } };
  const result = await updateIngredientVersionedAction(auth, {
    id: "00000000-0000-4000-8000-000000000001",
    version: 1,
    patch: { unit: "kom" },
  });
  assert.equal(result.error?.code, "VALIDATION_ERROR");
  assert.equal(result.error?.message, "unit_in_use");
});
