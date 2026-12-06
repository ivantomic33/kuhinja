import { IngredientsWorkspace } from "@/components/ingredients/IngredientsWorkspace";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import type { CachedIngredient } from "@/lib/offline/cache";
import { dehydrateQuery, Hydrate } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { createClient } from "@/lib/supabase/server";
import type { Ingredient } from "@/lib/supabase/database.types";
import { buildIngredientsMeta, costShareLeader } from "@/lib/ingredients/meta";
import type { CalcUnit } from "@/lib/calc/foodcost";
import { belgradeMonthBounds } from "@/lib/waste/period";
import { getEntitlements } from "@/lib/plan/entitlements";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { requirePageRole } from "@/lib/workspace/server";

export default async function IngredientsPage() {
  const active = await requirePageRole("chef");
  const workspaceId = active?.workspaceId ?? "00000000-0000-0000-0000-000000000000";
  const supabase = await createClient();

  const [venuesRes, ingredientsRes, recipesRes, templatesRes] = await Promise.all([
    supabase.from("venues").select("id").eq("workspace_id", workspaceId).order("created_at", { ascending: true }).limit(1),
    supabase
      .from("ingredients")
      .select("id, venue_id, name, unit, price, waste_percent, notes, version")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true })
      .limit(200),
    supabase
      .from("recipes")
      .select("id, name, venue_id, portions, selling_price, description")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase.from("checklist_templates").select("id, name, venue_id").eq("workspace_id", workspaceId).order("name", { ascending: true }),
  ]);
  const venueId = venuesRes.data?.[0]?.id ?? null;

  // §9.3 meta: suppliers, recipe usage, 30-day price change (Pro+ priceHistory).
  const plan = active ? await readWorkspacePlan(supabase, workspaceId) : "free";
  const withHistory = getEntitlements(plan).priceHistory;
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [metaIngredientsRes, suppliersRes, recipeItemsRes, historyRes] = active
    ? await Promise.all([
        supabase
          .from("ingredients")
          .select("id, price, supplier_id, updated_at" as "id, price")
          .eq("workspace_id" as "id", active.workspaceId)
          .limit(1000),
        supabase.from("suppliers").select("id, name").eq("workspace_id", active.workspaceId).limit(500),
        supabase.from("recipe_items").select("ingredient_id, recipe_id").eq("workspace_id", workspaceId).limit(10000),
        withHistory
          ? supabase
              .from("ingredient_price_history")
              .select("ingredient_id, price, recorded_at")
              .eq("workspace_id", workspaceId)
              .gte("recorded_at", since)
              .order("recorded_at", { ascending: false })
              .limit(5000)
          : Promise.resolve(null),
      ])
    : [null, null, null, null];
  // D25: current-month (Europe/Belgrade) sales × recipe items → top cost share.
  const month = belgradeMonthBounds();
  const salesRes = active
    ? await supabase
        .from("recipe_sales")
        .select("recipe_id, portions")
        .eq("workspace_id", active.workspaceId)
        .eq("undone", false)
        .gte("sale_date", month.from)
        .lte("sale_date", month.to)
        .limit(20000)
    : null;
  const sales = ((salesRes?.data ?? []) as Array<{ recipe_id: string | null; portions: unknown }>)
    .filter((row) => row.recipe_id)
    .map((row) => ({ recipeId: String(row.recipe_id), portions: Number(row.portions) || 0 }));
  const soldRecipeIds = [...new Set(sales.map((sale) => sale.recipeId))];
  const costItemsRes = soldRecipeIds.length
    ? await supabase
        .from("recipe_items")
        .select("recipe_id, ingredient_id, quantity, ingredients ( name, unit, price, waste_percent )")
        .in("recipe_id", soldRecipeIds.slice(0, 500))
    : null;
  const costLeader = costShareLeader({
    sales,
    recipes: ((recipesRes.data ?? []) as Array<{ id: string; portions: unknown }>).map((r) => ({
      id: String(r.id),
      portions: Number(r.portions) || 0,
    })),
    items: ((costItemsRes?.data ?? []) as Array<{ recipe_id: string; ingredient_id: string; quantity: unknown; ingredients: unknown }>)
      .flatMap((row) => {
        const raw = row.ingredients as
          | { name: string; unit: CalcUnit; price: unknown; waste_percent: unknown }
          | Array<{ name: string; unit: CalcUnit; price: unknown; waste_percent: unknown }>
          | null;
        const ing = Array.isArray(raw) ? raw[0] : raw;
        if (!ing) return [];
        return [{
          recipeId: String(row.recipe_id),
          ingredientId: String(row.ingredient_id),
          name: String(ing.name ?? ""),
          quantity: Number(row.quantity) || 0,
          unit: ing.unit,
          price: Number(ing.price) || 0,
          wastePercent: Number(ing.waste_percent) || 0,
        }];
      }),
  });

  const meta = buildIngredientsMeta({
    ingredients: ((metaIngredientsRes?.data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      price: Number(row.price) || 0,
      supplierId: (row.supplier_id as string | null) ?? null,
      updatedAt: (row.updated_at as string | null) ?? null,
    })),
    suppliers: (suppliersRes?.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "") })),
    recipeItems: (recipeItemsRes?.data ?? []).map((row) => ({ ingredientId: String(row.ingredient_id), recipeId: String(row.recipe_id) })),
    history: historyRes && !historyRes.error
      ? (historyRes.data ?? []).map((row) => ({
          ingredientId: String(row.ingredient_id),
          price: Number(row.price) || 0,
          recordedAt: String(row.recorded_at),
        }))
      : null,
  });
  meta.costLeader = costLeader ? { ...costLeader, month: month.from } : null;

  const ingredients = (ingredientsRes.data ?? []) as Pick<
    Ingredient,
    | "id"
    | "venue_id"
    | "name"
    | "unit"
    | "price"
    | "waste_percent"
    | "notes"
    | "version"
  >[];

  const ingredientRows: CachedIngredient[] = ingredients.map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    unit: row.unit,
    price: Number(row.price) || 0,
    waste_percent: Number(row.waste_percent) || 0,
    notes: row.notes,
    version: row.version,
  }));

  const recipeRows = (recipesRes.data ?? []).map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    description: row.description,
    portions: Number(row.portions) || 1,
    selling_price: Number(row.selling_price) || 0,
  }));

  const templateRows = (templatesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    venue_id: row.venue_id,
  }));

  return (
    <>
      <OfflineCacheSeeder
        recipes={recipeRows}
        ingredients={ingredientRows}
        templates={templateRows}
      />
      <Hydrate state={dehydrateQuery(queryKeys.ingredients(venueId), ingredientRows)}>
        <IngredientsWorkspace
          venueId={venueId}
          workspaceId={active?.workspaceId ?? null}
          meta={meta}
          loadError={Boolean(ingredientsRes.error || venuesRes.error)}
        />
      </Hydrate>
    </>
  );
}
