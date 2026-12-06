import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { CookRecipes } from "@/components/recipes/CookRecipes";
import { RecipesWorkspace } from "@/components/recipes/RecipesWorkspace";
import type { CachedIngredient } from "@/lib/offline/cache";
import { RECENT_RECIPE_LIMIT } from "@/lib/offline/cache";
import { hasMinPlan } from "@/lib/plan/entitlements";
import { dehydrateQuery, Hydrate } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { RECIPE_LIST_PAGE_SIZE } from "@/lib/recipes/list-params";
import { fetchRecipeListPageWithCosts } from "@/lib/recipes/list-server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { createClient } from "@/lib/supabase/server";
import { VENUE_TARGET_COLUMNS, venueFoodCostTarget } from "@/lib/venues/food-cost-target";
import type { Ingredient } from "@/lib/supabase/database.types";
import { canSeeCosts } from "@/lib/auth/permissions";
import { loadCookRecipeDetail, loadCookRecipes } from "@/lib/recipes/cook";
import { computeRecipeStats } from "@/lib/recipes/stats";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

type VenueTargetRow = { id: string; target_food_cost_min_pct?: unknown; target_food_cost_max_pct?: unknown };

/** First venue + its trošak namirnica band; tolerates the target migration not being applied yet. */
async function loadFirstVenue(supabase: Awaited<ReturnType<typeof createClient>>, workspaceId: string) {
  const query = (columns: string) =>
    Promise.resolve(supabase.from("venues").select(columns).eq("workspace_id", workspaceId).order("created_at", { ascending: true }).limit(1));
  let res = await query(`id, ${VENUE_TARGET_COLUMNS}`);
  if (res.error && (res.error as { code?: string }).code === "42703") res = await query("id");
  return { data: (res.data ?? null) as VenueTargetRow[] | null, error: res.error };
}

/**
 * Kuvar view (§6.3 / §9.2): data only from cook_recipes / cook_recipe_detail,
 * no OfflineCacheSeeder (it would cache ingredient prices), no money anywhere.
 */
async function CookRecipesPage({ workspaceId, selectedId }: { workspaceId: string; selectedId: string | null }) {
  const supabase = await createClient();
  const list = await loadCookRecipes(supabase, workspaceId);
  const pick = selectedId && list.rows.some((row) => row.id === selectedId) ? selectedId : list.rows[0]?.id ?? null;
  const selected = pick ? await loadCookRecipeDetail(supabase, pick) : null;
  return <CookRecipes rows={list.rows} selected={selected} loadError={list.error} />;
}

export default async function RecipesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const active = await resolveActiveWorkspace();
  if (active && !canSeeCosts(active.role)) {
    const raw = (await searchParams)?.r;
    return <CookRecipesPage workspaceId={active.workspaceId} selectedId={typeof raw === "string" ? raw : null} />;
  }
  const supabase = await createClient();
  const workspaceId = active?.workspaceId ?? "00000000-0000-0000-0000-000000000000";
  const [plan, venuesRes, ingredientsRes, templatesRes] = await Promise.all([
    active ? readWorkspacePlan(supabase, workspaceId) : Promise.resolve("free" as const),
    loadFirstVenue(supabase, workspaceId),
    supabase
      .from("ingredients")
      .select("id, venue_id, name, unit, price, waste_percent, notes")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true })
      .limit(RECENT_RECIPE_LIMIT),
    supabase.from("checklist_templates").select("id, name, venue_id").eq("workspace_id", workspaceId).order("name", { ascending: true }),
  ]);
  const canSeeInsights = hasMinPlan(plan, "pro");
  const venueId = venuesRes.data?.[0]?.id ?? null;
  const target = venueFoodCostTarget(venuesRes.data?.[0]);

  let listError = Boolean(venuesRes.error);
  let listPage = {
    rows: [] as Awaited<ReturnType<typeof fetchRecipeListPageWithCosts>>["rows"],
    totalCount: 0,
    page: 0,
    pageSize: RECIPE_LIST_PAGE_SIZE,
    pageCount: 1,
    query: "",
    sort: { column: "updated_at" as const, direction: "descending" as const },
  } as Awaited<ReturnType<typeof fetchRecipeListPageWithCosts>>;

  if (venueId) {
    try {
      listPage = await fetchRecipeListPageWithCosts(
        supabase,
        {
          venueId,
          query: "",
          page: 0,
          pageSize: RECIPE_LIST_PAGE_SIZE,
        },
        canSeeInsights,
      );
    } catch {
      listError = true;
    }
  }

  // KPIs over all recipes (the list is paginated): recipe_cost_snapshot.
  const snapshotRes = active
    ? await supabase
        .from("recipe_cost_snapshot")
        .select("portion_cost, food_cost_pct")
        .eq("workspace_id", active.workspaceId)
        .limit(5000)
    : null;
  const stats = computeRecipeStats(
    (snapshotRes && !snapshotRes.error ? snapshotRes.data ?? [] : []) as Array<{ portion_cost: number | null; food_cost_pct: number | null }>,
    target,
  );

  const ingredients = (ingredientsRes.data ?? []) as Pick<
    Ingredient,
    | "id"
    | "venue_id"
    | "name"
    | "unit"
    | "price"
    | "waste_percent"
    | "notes"
  >[];

  // Offline: only recent recipes from the first page (cap 20), never full catalog.
  const recipeRowsBase = listPage.rows.slice(0, RECENT_RECIPE_LIMIT).map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    description: row.description,
    portions: row.portions,
    selling_price: row.selling_price,
  }));

  const ingredientRows: CachedIngredient[] = ingredients.map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    unit: row.unit,
    price: Number(row.price) || 0,
    waste_percent: Number(row.waste_percent) || 0,
    notes: row.notes,
  }));

  const templateRows = (templatesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    venue_id: row.venue_id,
  }));

  const listKey = queryKeys.recipesList(venueId, {
    query: listPage.query,
    page: listPage.page,
    pageSize: listPage.pageSize,
    sort: listPage.sort,
  });

  return (
    <>
      <OfflineCacheSeeder
        recipes={recipeRowsBase}
        ingredients={ingredientRows}
        templates={templateRows}
      />
      <Hydrate state={dehydrateQuery(listKey, listPage)}>
        <RecipesWorkspace
          canSeeInsights={canSeeInsights}
          venueId={venueId}
          loadError={listError}
          initialListKey={listKey}
          target={target}
          stats={stats}
        />
      </Hydrate>
    </>
  );
}
