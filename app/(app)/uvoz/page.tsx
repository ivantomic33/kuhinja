import { PosImportWorkspace } from "@/components/pos-import/PosImportWorkspace";
import {
  listPosImports,
  type PosImportListItem,
} from "@/lib/pos-import/actions";
import { TREBOVANJE_INGREDIENTS_CAP, TREBOVANJE_RECIPES_CAP } from "@/lib/recipes/list-params";
import { mergeStockRows } from "@/lib/stock/actions";
import {
  saleRecipeSelect,
  toSaleRecipe,
  type SaleRecipeRow,
} from "@/lib/stock/saleFoodCost";
import type { RecipeForSale, StockRow } from "@/lib/stock/types";
import type { StockLevel } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

type VenueRow = {
  id: string;
  stock_levels: Pick<
    StockLevel,
    | "id"
    | "venue_id"
    | "ingredient_id"
    | "qty"
    | "min_qty"
    | "used_today"
    | "used_on"
  >[];
};

async function loadRecipes(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<RecipeForSale[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select(saleRecipeSelect)
    .order("name", { ascending: true })
    .limit(TREBOVANJE_RECIPES_CAP);

  if (error || !data) return [];
  return (data as SaleRecipeRow[]).map(toSaleRecipe);
}

async function loadStock(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ venueId: string | null; rows: StockRow[] }> {
  const [venuesRes, ingredientsRes] = await Promise.all([
    supabase
      .from("venues")
      .select(
        "id, stock_levels(id, venue_id, ingredient_id, qty, min_qty, used_today, used_on)",
      )
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("ingredients")
      .select("id, name, unit, price")
      .order("name", { ascending: true })
      .limit(TREBOVANJE_INGREDIENTS_CAP),
  ]);

  const venue = venuesRes.data?.[0] as VenueRow | undefined;
  if (!venue) return { venueId: null, rows: [] };

  const ingredients = (ingredientsRes.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    unit: row.unit,
    price: Number(row.price) || 0,
  }));

  return {
    venueId: venue.id,
    rows: mergeStockRows({
      venueId: venue.id,
      ingredients,
      levels: venue.stock_levels,
    }),
  };
}

export default async function PosImportPage() {
  const supabase = await createClient();
  const workspace = await resolveActiveWorkspace();
  const workspaceId = workspace?.workspaceId ?? null;

  let locked = true;
  let recipes: RecipeForSale[] = [];
  let stockRows: StockRow[] = [];
  let venueId: string | null = null;
  let initialRecent: PosImportListItem[] = [];

  if (workspaceId) {
    const [{ data: hasFeature }, loadedRecipes, loadedStock] =
      await Promise.all([
        supabase.rpc("workspace_has_feature", {
          p_workspace_id: workspaceId,
          p_feature: "pos_import",
        }),
        loadRecipes(supabase).catch(() => [] as RecipeForSale[]),
        loadStock(supabase).catch(() => ({
          venueId: null as string | null,
          rows: [] as StockRow[],
        })),
      ]);
    locked = !hasFeature;
    recipes = loadedRecipes;
    stockRows = loadedStock.rows;
    venueId = loadedStock.venueId;

    if (!locked) {
      const recent = await listPosImports({
        workspaceId,
        venueId: venueId ?? undefined,
        limit: 10,
      }).catch(() => null);
      if (recent && "data" in recent) initialRecent = recent.data;
    }
  }

  return (
    <PosImportWorkspace
      workspaceId={workspaceId}
      venueId={venueId}
      locked={locked}
      recipes={recipes}
      stockRows={stockRows}
      initialRecent={initialRecent}
    />
  );
}
