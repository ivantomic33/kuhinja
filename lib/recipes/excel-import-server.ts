import "server-only";
import type { ImportError } from "@/lib/ingredients/excel-import-server";
import { getEntitlements, isUnlimited } from "@/lib/plan/entitlements";
import type { createClient } from "@/lib/supabase/server";
import { loadActiveVenueId } from "@/lib/trebovanje/load";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { planRecipeImport, type RecipeImportPlan } from "./excel-import";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const err = (code: string, message: string, status = 400): { error: ImportError } => ({ error: { code, message, status } });

export type RecipeImportContext = {
  venueId: string;
  ingredients: Array<{ id: string; name: string; unit: string }>;
  existingRecipes: string[];
  remaining: number;
};

/** Venue ingredients and recipe names (RLS-scoped) plus the remaining `maxRecipes` slots. */
export async function loadRecipeImportContext(supabase: ServerClient, workspaceId: string): Promise<RecipeImportContext | { error: ImportError }> {
  const venueId = await loadActiveVenueId(supabase, workspaceId);
  if (!venueId) return err("NO_VENUE", "Nema lokala za uvoz.", 404);
  const [ingredientsRes, recipesRes, plan] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit").eq("venue_id", venueId).limit(5000),
    supabase.from("recipes").select("name").eq("venue_id", venueId).limit(5000),
    readWorkspacePlan(supabase, workspaceId).catch(() => null),
  ]);
  if (ingredientsRes.error || recipesRes.error || !plan) return err("INTERNAL_ERROR", "Podaci nisu učitani.", 500);
  const existingRecipes = (recipesRes.data ?? []).map((row) => String(row.name ?? ""));
  const max = getEntitlements(plan).maxRecipes;
  return {
    venueId,
    ingredients: (ingredientsRes.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? ""), unit: String(row.unit ?? "") })),
    existingRecipes,
    remaining: isUnlimited(max) ? Number.POSITIVE_INFINITY : Math.max(0, max - existingRecipes.length),
  };
}

export function planRecipesFromTable(table: { headers: string[]; records: string[][] }, ctx: RecipeImportContext): RecipeImportPlan | { error: ImportError } {
  const plan = planRecipeImport({ ...table, ingredients: ctx.ingredients, existingRecipes: ctx.existingRecipes, remaining: ctx.remaining });
  if ("error" in plan) {
    if (plan.error === "NO_COLUMNS") return err("NO_COLUMNS", "Nedostaju kolone Recept, Porcije, Sastojak i Količina. Preuzmi šablon.");
    if (plan.error === "TOO_MANY_ROWS") return err("TOO_MANY_ROWS", "Najviše 2000 redova po uvozu.");
    return err("NO_ROWS", "Tabela nema redova sa podacima.");
  }
  return plan;
}

/**
 * Create each "novo" recipe, then its items via `replace_recipe_items` (one
 * transaction per recipe). A recipe whose items fail is removed again, so a
 * re-run of the same file picks it up; existing recipes are never touched.
 */
export async function applyRecipeImportPlan(supabase: ServerClient, ctx: RecipeImportContext, plan: RecipeImportPlan): Promise<{ created: number; skipped: number } | { error: ImportError }> {
  let created = 0;
  for (const recipe of plan.recipes) {
    if (recipe.status !== "novo" || recipe.portions == null) continue;
    const { data, error } = await supabase
      .from("recipes")
      .insert({ venue_id: ctx.venueId, name: recipe.name, portions: recipe.portions, selling_price: recipe.sellingPrice ?? 0 })
      .select("id")
      .single();
    if (error || !data) {
      const message = created
        ? `Uvoz je prekinut kod recepta „${recipe.name}" posle ${created} sačuvanih. Ponovo uvezi isti fajl za ostatak.`
        : "Uvoz nije sačuvan. Ništa nije promenjeno.";
      return err(error?.code === "23505" ? "CONFLICT" : "INTERNAL_ERROR", message, 500);
    }
    const items = await supabase.rpc("replace_recipe_items", { p_recipe_id: data.id, p_items: recipe.items });
    if (items.error) {
      await supabase.from("recipes").delete().eq("id", data.id);
      return err("INTERNAL_ERROR", `Sastojci recepta „${recipe.name}" nisu sačuvani. Sačuvano recepata: ${created}.`, 500);
    }
    created += 1;
  }
  return { created, skipped: plan.counts.greska + plan.counts.limit + plan.counts.postoji };
}
