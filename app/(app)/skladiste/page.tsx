import { Suspense } from "react";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { StockWorkspace } from "@/components/stock/StockWorkspace";
import { getEntitlement } from "@/lib/billing/entitlements";
import { RECENT_RECIPE_LIMIT, type CachedIngredient } from "@/lib/offline/cache";
import {
  TREBOVANJE_INGREDIENTS_CAP,
  TREBOVANJE_RECIPES_CAP,
} from "@/lib/recipes/list-params";
import { mergeStockRows } from "@/lib/stock/actions";
import { supplierNameOf } from "@/lib/stock/read";
import { saleRecipeSelect, toSaleRecipe, type SaleRecipeRow } from "@/lib/stock/saleFoodCost";
import { createClient, getServerUser } from "@/lib/supabase/server";
import type {
  StockLevel,
} from "@/lib/supabase/database.types";
import { requirePageRole } from "@/lib/workspace/server";

type VenueRow = { id: string; stock_levels: (Pick<StockLevel, "id" | "venue_id" | "ingredient_id" | "qty" | "min_qty" | "used_today" | "used_on"> & { storage_location?: string | null; stock_level_locations?: { location: string | null; qty: number }[] | null })[] };

export type SkladisteLoadMeta = {
  recipesTruncated: boolean;
  ingredientsTruncated: boolean;
  recipesCap: number;
  ingredientsCap: number;
  recipesLoaded: number;
  ingredientsLoaded: number;
};

async function loadRecipes(supabase: Awaited<ReturnType<typeof createClient>>, workspaceId: string) {
  const { data, error } = await supabase
    .from("recipes")
    .select(saleRecipeSelect)
    .eq("workspace_id", workspaceId)
    .order("name", { ascending: true })
    .limit(TREBOVANJE_RECIPES_CAP);

  if (error) return null;
  const recipeRecords = (data ?? []) as SaleRecipeRow[];
  const recipes = recipeRecords.map(toSaleRecipe);

  const recipeRows = recipeRecords.map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    description: row.description,
    portions: Number(row.portions) || 1,
    selling_price: Number(row.selling_price) || 0,
  }));

  return {
    recipes,
    recipeRows,
    truncated: recipeRecords.length >= TREBOVANJE_RECIPES_CAP,
    loaded: recipeRecords.length,
  };
}

async function loadTemplates(supabase: Awaited<ReturnType<typeof createClient>>, workspaceId: string) {
  const { data, error } = await supabase
    .from("checklist_templates")
    .select("id, name, venue_id")
    .eq("workspace_id", workspaceId)
    .order("name", { ascending: true });
  return error ? undefined : data ?? [];
}

async function DeferredOfflineCache({
  ingredients,
  recipeData,
  templates,
}: {
  ingredients?: CachedIngredient[];
  recipeData: ReturnType<typeof loadRecipes>;
  templates: ReturnType<typeof loadTemplates>;
}) {
  const [recipes, templateRows] = await Promise.all([recipeData, templates]);
  // Offline: only recent recipes, never the full trebovanje catalog.
  const recent = recipes?.recipeRows.slice(0, RECENT_RECIPE_LIMIT);
  return <OfflineCacheSeeder ingredients={ingredients} recipes={recent} templates={templateRows} />;
}

export default async function SkladistePage() {
  const workspace = await requirePageRole("chef");
  const workspaceId = workspace?.workspaceId ?? "00000000-0000-0000-0000-000000000000";
  const supabase = await createClient();
  const recipeData = loadRecipes(supabase, workspaceId).catch(() => null);
  const templates = loadTemplates(supabase, workspaceId).catch(() => undefined);
  const [user, venuesRes, ingredientsRes] = await Promise.all([
    getServerUser(),
    supabase
      .from("venues")
      .select("id, stock_levels(id, venue_id, ingredient_id, qty, min_qty, used_today, used_on, storage_location, stock_level_locations(location, qty))")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("ingredients")
      .select("id, venue_id, name, unit, price, waste_percent, notes, supplier:suppliers(name)")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true })
      .limit(TREBOVANJE_INGREDIENTS_CAP),
  ]);
  const venue = venuesRes.data?.[0] as VenueRow | undefined;
  const ingredients = (ingredientsRes.data ?? []) as CachedIngredient[];
  const ingredientRows = ingredients.map((row) => ({
    ...row,
    price: Number(row.price) || 0,
    waste_percent: Number(row.waste_percent) || 0,
  }));
  const stockRows = venue ? mergeStockRows({
    venueId: venue.id,
    // Same shape as the client refresh (fetchStockRows): sub-line „{Mesto} · {Dobavljač}“ on first paint.
    ingredients: ingredientRows.map((row) => ({
      ...row,
      supplierName: supplierNameOf((row as { supplier?: unknown }).supplier),
    })),
    levels: venue.stock_levels,
  }) : [];

  const [recipesResolved, entitlement] = await Promise.all([
    recipeData,
    user ? getEntitlement(supabase, user.id).catch(() => null) : null,
  ]);
  const saleReport = entitlement?.features.foodCostVariance ? "details"
    : entitlement?.isPremium ? "summary" : null;
  const loadMeta: SkladisteLoadMeta = {
    recipesTruncated: Boolean(recipesResolved?.truncated),
    ingredientsTruncated: ingredientRows.length >= TREBOVANJE_INGREDIENTS_CAP,
    recipesCap: TREBOVANJE_RECIPES_CAP,
    ingredientsCap: TREBOVANJE_INGREDIENTS_CAP,
    recipesLoaded: recipesResolved?.loaded ?? 0,
    ingredientsLoaded: ingredientRows.length,
  };

  return (
    <>
      <Suspense fallback={null}>
        <DeferredOfflineCache
          ingredients={ingredientsRes.error ? undefined : ingredientRows}
          recipeData={recipeData}
          templates={templates}
        />
      </Suspense>
      <StockWorkspace
        venueId={venue?.id ?? null}
        initialRows={stockRows}
        recipes={recipeData.then((result) => result?.recipes ?? null)}
        loadError={Boolean(ingredientsRes.error || venuesRes.error)}
        userId={user?.id ?? null}
        saleReport={saleReport}
        loadMeta={loadMeta}
      />
    </>
  );
}
