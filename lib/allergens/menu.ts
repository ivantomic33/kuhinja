/** Parses the menu_allergen_totals RPC result (no I/O, safe to unit test). */
import { isAllergenCode, type AllergenCode, type AllergenPresence } from "./catalog.ts";

export type MenuAllergenRecipe = {
  id: string;
  name: string;
  totals: Partial<Record<AllergenCode, AllergenPresence>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Drops malformed rows and unknown codes; "contains" wins over "trace". */
export function parseMenuAllergenTotals(raw: unknown): MenuAllergenRecipe[] {
  if (!Array.isArray(raw)) return [];
  const recipes: MenuAllergenRecipe[] = [];
  for (const row of raw) {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") continue;
    const totals: Partial<Record<AllergenCode, AllergenPresence>> = {};
    for (const item of Array.isArray(row.totals) ? row.totals : []) {
      if (!isRecord(item) || typeof item.code !== "string" || !isAllergenCode(item.code)) continue;
      if (item.presence !== "contains" && item.presence !== "trace") continue;
      if (totals[item.code] !== "contains") totals[item.code] = item.presence;
    }
    recipes.push({ id: row.id, name: row.name, totals });
  }
  return recipes;
}
