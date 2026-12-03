import {
  saleRecipeSelect,
  toSaleRecipe,
  type SaleRecipeRow,
} from "@/lib/stock/saleFoodCost";
import type { RecipeForSale } from "@/lib/stock/types";
import type { createClient } from "@/lib/supabase/server";
import { TREBOVANJE_RECIPES_CAP } from "@/lib/recipes/list-params";
import type { NormRecipeInput } from "./calc";

export type NormativiVenue = {
  id: string;
  name: string;
};

export type NormativiSalesMap = Record<string, number>;

type Supabase = Awaited<ReturnType<typeof createClient>>;

export function toNormRecipeInput(recipe: RecipeForSale): NormRecipeInput {
  return {
    id: recipe.id,
    name: recipe.name,
    portions: recipe.portions,
    sellingPrice: recipe.sellingPrice,
    items: recipe.items.map((item) => ({
      ingredientId: item.ingredientId,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      wastePercent: item.wastePercent,
      price: item.price,
    })),
  };
}

/** Load venues for the active workspace (RLS-scoped). */
/** True when the venue belongs to `workspaceId` (the workspace whose plan was checked). */
export async function venueInWorkspace(
  supabase: Supabase,
  venueId: string,
  workspaceId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("venues")
    .select("id")
    .eq("id", venueId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  return Boolean(data);
}

export async function loadNormativiVenues(
  supabase: Supabase,
): Promise<NormativiVenue[]> {
  const { data, error } = await supabase
    .from("venues")
    .select("id, name")
    .order("created_at", { ascending: true })
    .limit(50);

  if (error || !data) return [];
  return data.map((row) => ({
    id: String(row.id),
    name: String(row.name ?? "Lokal"),
  }));
}

/** Recipes for a venue with ingredient lines (for norms). */
export async function loadNormativiRecipes(
  supabase: Supabase,
  venueId: string,
): Promise<NormRecipeInput[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select(saleRecipeSelect)
    .eq("venue_id", venueId)
    .order("name", { ascending: true })
    .limit(TREBOVANJE_RECIPES_CAP);

  if (error || !data) return [];
  return (data as SaleRecipeRow[]).map((row) =>
    toNormRecipeInput(toSaleRecipe(row)),
  );
}

/**
 * Sold portions per recipe from recipe_sales.
 * Excludes undone rows; filters by venue + inclusive date range.
 * Prefers RPC `normativ_sales` when available, else direct select under RLS.
 */
export async function loadNormativiSales(
  supabase: Supabase,
  venueId: string,
  from: string,
  to: string,
): Promise<NormativiSalesMap> {
  const rpc = await supabase.rpc("normativ_sales" as never, {
    p_venue_id: venueId,
    p_from: from,
    p_to: to,
  } as never);

  if (!rpc.error && Array.isArray(rpc.data)) {
    const map: NormativiSalesMap = {};
    for (const row of rpc.data as unknown as Array<Record<string, unknown>>) {
      const id = String(row.recipe_id ?? "");
      if (!id) continue;
      map[id] = (map[id] ?? 0) + (Number(row.portions) || 0);
    }
    return map;
  }

  // Direct select under RLS (pos_import or accounting_norms).
  // Tables land in generated types after `pnpm db:types` on a migrated stack.
  const { data, error } = await supabase
    .from("recipe_sales" as never)
    .select("recipe_id, portions" as never)
    .eq("venue_id" as never, venueId as never)
    .eq("undone" as never, false as never)
    .gte("sale_date" as never, from as never)
    .lte("sale_date" as never, to as never)
    .limit(5000);

  if (error || !data) return {};

  const map: NormativiSalesMap = {};
  for (const row of data as unknown as Array<Record<string, unknown>>) {
    const id = String(row.recipe_id ?? "");
    if (!id) continue;
    map[id] = (map[id] ?? 0) + (Number(row.portions) || 0);
  }
  return map;
}

export async function loadNormativiBundle(
  supabase: Supabase,
  venueId: string,
  from: string,
  to: string,
): Promise<{
  recipes: NormRecipeInput[];
  sales: NormativiSalesMap;
}> {
  const [recipes, sales] = await Promise.all([
    loadNormativiRecipes(supabase, venueId),
    loadNormativiSales(supabase, venueId, from, to),
  ]);
  return { recipes, sales };
}
