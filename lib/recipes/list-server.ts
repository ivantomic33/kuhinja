import "server-only";

import {
  getRecipeFoodCost,
  type RecipeCostLine,
  type RecipeFoodCost,
} from "@/lib/calc/recipe-food-cost";
import {
  RECIPE_ITEMS_BATCH_CAP,
  normalizeRecipeListParams,
  rangeForPage,
  recipeNameIlikePattern,
  resolveListPage,
  type RecipeListParams,
  type RecipeListSort,
} from "@/lib/recipes/list-params";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type RecipeListItemRow = {
  id: string;
  venue_id: string;
  name: string;
  description: string | null;
  portions: number;
  selling_price: number;
  updated_at?: string | null;
  foodCost?: RecipeFoodCost;
  /** Redesign §9.2: "{n} sastojka" sub-line. */
  ingredientCount?: number;
  /** Allergen codes of the recipe's ingredients (shown on Pro+). */
  allergens?: string[];
};

export type RecipeListPageResult = {
  rows: RecipeListItemRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  pageCount: number;
  query: string;
  sort: RecipeListSort;
};

type RecipeIngredientJoin = {
  id?: string;
  name: string;
  unit: string;
  price: number | string | null;
  waste_percent: number | string | null;
};

type RecipeItemJoinRow = {
  id: string;
  recipe_id: string;
  quantity: number | string | null;
  ingredients: RecipeIngredientJoin | RecipeIngredientJoin[] | null;
};

const LIST_SELECT =
  "id, name, venue_id, portions, selling_price, description, updated_at" as const;

function mapBaseRow(row: {
  id: string;
  name: string;
  venue_id: string;
  portions: number | string | null;
  selling_price: number | string | null;
  description?: string | null;
  updated_at?: string | null;
}): RecipeListItemRow {
  return {
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    description: row.description ?? null,
    portions: Number(row.portions) || 1,
    selling_price: Number(row.selling_price) || 0,
    updated_at: row.updated_at ?? null,
  };
}

/**
 * Load one page of recipes (no nested items). Uses the caller’s user-scoped
 * Supabase client so RLS stays in force — never the service role.
 */
export async function fetchRecipeListPage(
  supabase: Supabase,
  params: RecipeListParams,
): Promise<RecipeListPageResult> {
  const normalized = normalizeRecipeListParams(params);
  if (!normalized.venueId) {
    return {
      rows: [],
      totalCount: 0,
      page: 0,
      pageSize: normalized.pageSize,
      pageCount: 1,
      query: normalized.query,
      sort: normalized.sort,
    };
  }

  const pattern = recipeNameIlikePattern(normalized.query);
  const ascending = normalized.sort.direction === "ascending";

  // "Iznad cilja" across all recipes: ids from recipe_cost_snapshot (chef+).
  let onlyIds: string[] | null = null;
  const overPct = params.overTargetPct;
  if (overPct != null && Number.isFinite(overPct)) {
    const { data: over, error: overError } = await supabase
      .from("recipe_cost_snapshot")
      .select("recipe_id")
      .gt("food_cost_pct", overPct)
      .limit(2000);
    if (overError) throw new Error(overError.message || "Failed to load recipes.");
    onlyIds = (over ?? []).map((row) => String(row.recipe_id));
    if (onlyIds.length === 0) {
      return {
        rows: [],
        totalCount: 0,
        page: 0,
        pageSize: normalized.pageSize,
        pageCount: 1,
        query: normalized.query,
        sort: normalized.sort,
      };
    }
  }

  const runQuery = async (page: number) => {
    const { from, to } = rangeForPage(page, normalized.pageSize);
    let q = supabase
      .from("recipes")
      .select(LIST_SELECT, { count: "exact" })
      .eq("venue_id", normalized.venueId)
      .order(normalized.sort.column, { ascending, nullsFirst: false })
      // Stable tie-break so equal sort keys never reshuffle across pages.
      .order("id", { ascending: true });

    if (pattern) {
      // ESCAPE '\' matches escapeIlikePattern()
      q = q.ilike("name", pattern);
    }
    if (onlyIds) q = q.in("id", onlyIds);

    return q.range(from, to);
  };

  let page = normalized.page;
  let { data, error, count } = await runQuery(page);

  if (error) {
    throw new Error(error.message || "Failed to load recipes.");
  }

  const totalCount = count ?? 0;
  const resolved = resolveListPage(page, totalCount, normalized.pageSize);
  if (resolved.outOfRange && resolved.page !== page) {
    page = resolved.page;
    ({ data, error, count } = await runQuery(page));
    if (error) {
      throw new Error(error.message || "Failed to load recipes.");
    }
  }

  const rows = ((data ?? []) as Parameters<typeof mapBaseRow>[0][]).map(mapBaseRow);
  const pageCount = resolveListPage(page, count ?? totalCount, normalized.pageSize).pageCount;

  return {
    rows,
    totalCount: count ?? totalCount,
    page,
    pageSize: normalized.pageSize,
    pageCount,
    query: normalized.query,
    sort: normalized.sort,
  };
}

/** Second query: recipe_items for the page IDs only, then food-cost in process. */
export async function attachRecipeFoodCosts(
  supabase: Supabase,
  rows: RecipeListItemRow[],
  canSeeInsights: boolean,
): Promise<RecipeListItemRow[]> {
  if (rows.length === 0) return rows;

  const ids = rows.map((row) => row.id);
  const { data, error } = await supabase
    .from("recipe_items")
    .select(
      "id, recipe_id, quantity, ingredients ( id, name, unit, price, waste_percent )",
    )
    .in("recipe_id", ids)
    .limit(RECIPE_ITEMS_BATCH_CAP);

  if (error) {
    // List still usable without cost cells.
    return rows.map((row) => ({ ...row, foodCost: getRecipeFoodCost([], row.selling_price, canSeeInsights) }));
  }

  const linesByRecipe = new Map<string, RecipeCostLine[]>();
  for (const item of (data ?? []) as RecipeItemJoinRow[]) {
    const ing = Array.isArray(item.ingredients) ? item.ingredients[0] : item.ingredients;
    if (!ing) continue;
    const list = linesByRecipe.get(item.recipe_id) ?? [];
    list.push({
      id: item.id,
      name: ing.name,
      quantity: Number(item.quantity) || 0,
      quantityUnit: ing.unit as RecipeCostLine["quantityUnit"],
      price: Number(ing.price) || 0,
      priceUnit: ing.unit as RecipeCostLine["priceUnit"],
      lossPercent: Number(ing.waste_percent) || 0,
    });
    linesByRecipe.set(item.recipe_id, list);
  }

  // Allergens per recipe from ingredient_allergens (one batched read).
  const ingredientIdsByRecipe = new Map<string, Set<string>>();
  for (const item of (data ?? []) as RecipeItemJoinRow[]) {
    const ing = Array.isArray(item.ingredients) ? item.ingredients[0] : item.ingredients;
    if (!ing?.id) continue;
    const set = ingredientIdsByRecipe.get(item.recipe_id) ?? new Set<string>();
    set.add(ing.id);
    ingredientIdsByRecipe.set(item.recipe_id, set);
  }
  const allIngredientIds = [...new Set([...ingredientIdsByRecipe.values()].flatMap((set) => [...set]))];
  const allergensByIngredient = new Map<string, string[]>();
  if (allIngredientIds.length > 0) {
    const { data: allergenRows } = await supabase
      .from("ingredient_allergens")
      .select("ingredient_id, allergen_code")
      .in("ingredient_id", allIngredientIds.slice(0, 1000));
    for (const raw of (allergenRows ?? []) as unknown as Array<{ ingredient_id: string; allergen_code: string }>) {
      const list = allergensByIngredient.get(raw.ingredient_id) ?? [];
      list.push(raw.allergen_code);
      allergensByIngredient.set(raw.ingredient_id, list);
    }
  }

  return rows.map((row) => {
    const ids = [...(ingredientIdsByRecipe.get(row.id) ?? [])];
    const allergens = [...new Set(ids.flatMap((id) => allergensByIngredient.get(id) ?? []))].sort();
    return {
      ...row,
      ingredientCount: (linesByRecipe.get(row.id) ?? []).length,
      allergens,
      foodCost: getRecipeFoodCost(
        linesByRecipe.get(row.id) ?? [],
        row.selling_price,
        canSeeInsights,
        row.portions,
      ),
    };
  });
}

export async function fetchRecipeListPageWithCosts(
  supabase: Supabase,
  params: RecipeListParams,
  canSeeInsights: boolean,
): Promise<RecipeListPageResult> {
  const page = await fetchRecipeListPage(supabase, params);
  const rows = await attachRecipeFoodCosts(supabase, page.rows, canSeeInsights);
  return { ...page, rows };
}
