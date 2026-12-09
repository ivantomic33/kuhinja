import { normalizeQuantity, type CalcUnit } from "@/lib/calc/foodcost";
import {
  EXCEL_IMPORT_MAX_ROWS,
  normImportText,
  parseImportPrice,
  parseImportUnit,
} from "@/lib/ingredients/excel-import";

/**
 * Recepti import from Excel/CSV (§9.10). Pure planning: one row = one recipe
 * ingredient, rows grouped by recipe name (an empty name continues the recipe
 * above, so merged cells work). Ingredients are matched to existing ones by
 * name; existing recipes are skipped, never overwritten or deleted.
 */
export type RecipeImportColumns = {
  recipe: number;
  portions: number;
  ingredient: number;
  quantity: number;
  unit: number | null;
  price: number | null;
};

const HEADER_ALIASES: Record<keyof RecipeImportColumns, string[]> = {
  recipe: ["recept", "naziv recepta", "jelo", "recipe"],
  portions: ["porcije", "porcija", "broj porcija", "portions"],
  ingredient: ["sastojak", "naziv sastojka", "ingredient"],
  quantity: ["kolicina", "kol.", "kol", "quantity", "qty"],
  unit: ["jm", "j.m.", "jedinica", "jedinica mere", "unit"],
  price: ["prodajna cena", "prodajna cena (din)", "cena", "cena (din)", "selling price", "price"],
};

export function detectRecipeImportColumns(headers: readonly string[]): RecipeImportColumns | null {
  const normalized = headers.map((h) => normImportText(h));
  const find = (key: keyof RecipeImportColumns) => normalized.findIndex((h) => HEADER_ALIASES[key].includes(h));
  const recipe = find("recipe");
  const portions = find("portions");
  const ingredient = find("ingredient");
  const quantity = find("quantity");
  if (recipe < 0 || portions < 0 || ingredient < 0 || quantity < 0) return null;
  const unit = find("unit");
  const price = find("price");
  return { recipe, portions, ingredient, quantity, unit: unit < 0 ? null : unit, price: price < 0 ? null : price };
}

export type RecipeImportStatus = "novo" | "postoji" | "greska" | "limit";

export type RecipeImportLine = {
  line: number;
  ingredient: string;
  quantity: number | null;
  unit: string;
  error?: string;
};

export type RecipeImportRecipe = {
  /** First file line of this recipe. */
  line: number;
  name: string;
  portions: number | null;
  sellingPrice: number | null;
  status: RecipeImportStatus;
  error?: string;
  lines: RecipeImportLine[];
  /** Quantities already normalized to each ingredient's own unit. */
  items: Array<{ ingredient_id: string; quantity: number }>;
};

export type RecipeImportPlan = {
  recipes: RecipeImportRecipe[];
  counts: Record<RecipeImportStatus, number>;
  lineErrors: number;
};

export type ExistingRecipeIngredient = { id: string; name: string; unit: string };

const MAX_ITEMS_PER_RECIPE = 500;
const key = (value: string) => value.trim().toLocaleLowerCase("sr-Latn");

export function planRecipeImport(input: {
  headers: readonly string[];
  records: readonly string[][];
  ingredients: readonly ExistingRecipeIngredient[];
  existingRecipes: readonly string[];
  /** Remaining slots for new recipes (Infinity when unlimited). */
  remaining: number;
}): RecipeImportPlan | { error: "NO_COLUMNS" | "NO_ROWS" | "TOO_MANY_ROWS" } {
  const columns = detectRecipeImportColumns(input.headers);
  if (!columns) return { error: "NO_COLUMNS" };
  const indexed = input.records
    .map((record, index) => ({ record, line: index + 2 }))
    .filter(({ record }) => record.some((cell) => String(cell ?? "").trim() !== ""));
  if (indexed.length === 0) return { error: "NO_ROWS" };
  if (indexed.length > EXCEL_IMPORT_MAX_ROWS) return { error: "TOO_MANY_ROWS" };

  const ingredientByName = new Map(input.ingredients.map((i) => [key(i.name), i]));
  const existingRecipes = new Set(input.existingRecipes.map(key));
  const groups = new Map<string, { recipe: RecipeImportRecipe; portionValues: Set<number>; priceValues: Set<number>; seen: Set<string> }>();
  let current = "";

  for (const { record, line } of indexed) {
    const cell = (i: number | null) => (i == null ? "" : String(record[i] ?? "").trim());
    const recipeName = cell(columns.recipe) || current;
    current = recipeName;
    const groupKey = key(recipeName);
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        recipe: { line, name: recipeName, portions: null, sellingPrice: null, status: "novo", lines: [], items: [] },
        portionValues: new Set(), priceValues: new Set(), seen: new Set(),
      };
      groups.set(groupKey, group);
    }

    const rawPortions = cell(columns.portions);
    const rawPrice = cell(columns.price);
    const rawIngredient = cell(columns.ingredient);
    const rawUnit = cell(columns.unit);
    const quantity = parseImportPrice(cell(columns.quantity));
    const entry: RecipeImportLine = { line, ingredient: rawIngredient, quantity, unit: rawUnit };
    group.recipe.lines.push(entry);

    const portions = rawPortions ? parseImportPrice(rawPortions) : null;
    const price = rawPrice ? parseImportPrice(rawPrice) : null;
    if (rawPortions && (portions == null || portions <= 0)) { entry.error = "Broj porcija mora biti broj veći od 0."; continue; }
    if (rawPrice && (price == null || price < 0)) { entry.error = "Prodajna cena mora biti broj ≥ 0."; continue; }
    if (portions != null) group.portionValues.add(portions);
    if (price != null) group.priceValues.add(price);

    if (!recipeName) { entry.error = "Naziv recepta je obavezan."; continue; }
    if (recipeName.length > 120) { entry.error = "Naziv recepta je duži od 120 znakova."; continue; }
    if (!rawIngredient) { entry.error = "Sastojak je obavezan."; continue; }
    const ingredient = ingredientByName.get(key(rawIngredient));
    if (!ingredient) { entry.error = `Sastojak „${rawIngredient}" ne postoji. Prvo ga dodaj ili uvezi.`; continue; }
    entry.ingredient = ingredient.name;
    if (quantity == null || quantity <= 0) { entry.error = "Količina mora biti broj veći od 0."; continue; }
    const unit = rawUnit ? parseImportUnit(rawUnit) : (ingredient.unit as CalcUnit);
    if (!unit) { entry.error = "Nepoznata jedinica (g, kg, ml, l, kom, pak)."; continue; }
    entry.unit = unit;
    const normalized = normalizeQuantity(quantity, unit, ingredient.unit as CalcUnit);
    if (!Number.isFinite(normalized) || normalized <= 0) {
      entry.error = `Jedinica ${unit} ne ide uz sastojak u jedinici ${ingredient.unit}.`;
      continue;
    }
    if (group.seen.has(ingredient.id)) { entry.error = "Sastojak se ponavlja u istom receptu."; continue; }
    group.seen.add(ingredient.id);
    group.recipe.items.push({ ingredient_id: ingredient.id, quantity: normalized });
  }

  let remaining = input.remaining;
  let lineErrors = 0;
  const recipes: RecipeImportRecipe[] = [];
  for (const { recipe: group, portionValues, priceValues } of groups.values()) {
    const errors = group.lines.filter((l) => l.error).length;
    lineErrors += errors;
    group.portions = portionValues.size === 1 ? [...portionValues][0]! : null;
    group.sellingPrice = priceValues.size === 1 ? [...priceValues][0]! : priceValues.size === 0 ? 0 : null;
    if (!group.name) group.error = "Red nema naziv recepta.";
    else if (existingRecipes.has(key(group.name))) group.status = "postoji";
    else if (errors) group.error = errors === 1 ? "1 red ima grešku." : `${errors} reda imaju grešku.`;
    else if (portionValues.size === 0) group.error = "Broj porcija je obavezan (bar u prvom redu recepta).";
    else if (portionValues.size > 1) group.error = "Različit broj porcija u redovima istog recepta.";
    else if (priceValues.size > 1) group.error = "Različita prodajna cena u redovima istog recepta.";
    else if (group.items.length > MAX_ITEMS_PER_RECIPE) group.error = `Najviše ${MAX_ITEMS_PER_RECIPE} sastojaka po receptu.`;
    else if (remaining <= 0) group.status = "limit";
    else remaining -= 1;
    if (group.error) group.status = "greska";
    recipes.push(group);
  }

  const counts: Record<RecipeImportStatus, number> = { novo: 0, postoji: 0, greska: 0, limit: 0 };
  for (const recipe of recipes) counts[recipe.status] += 1;
  return { recipes, counts, lineErrors };
}
