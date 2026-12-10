import { entitlementSchema } from "@/lib/billing/entitlements";
import { restockIngredientPriceSchema } from "@/lib/schemas/stock";
import { belgradeToday } from "./math";
import type {
  SaleDeductionLine,
  StockMove,
  StockMoveType,
  StockRow,
  WriteOffReason,
} from "./types";
import { toStockPlaces, toStorageLocation } from "./types";

// Dynamic so the stock page's first-load JS does not include supabase-js.
const browserClient = async () => (await import("@/lib/supabase/client")).createClient();

function num(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** PostgREST errors are plain objects; rethrow as Error so callers can match messages. */
function rpcError(error: { message: string; code?: string }): Error {
  return Object.assign(new Error(error.message), { code: error.code });
}

function mapMove(row: {
  id: string;
  venue_id: string;
  ingredient_id: string;
  type: string;
  qty_delta: number | string;
  unit_cost: number | string | null;
  reason: string | null;
  note: string | null;
  sale_id: string | null;
  user_id: string | null;
  undone: boolean;
  created_at: string;
  ingredients?: { name?: string } | null;
}): StockMove {
  return {
    id: row.id,
    venueId: row.venue_id,
    ingredientId: row.ingredient_id,
    type: row.type as StockMoveType,
    qtyDelta: num(row.qty_delta),
    unitCost: row.unit_cost == null ? null : num(row.unit_cost),
    reason: row.reason,
    note: row.note,
    saleId: row.sale_id,
    userId: row.user_id,
    undone: Boolean(row.undone),
    createdAt: row.created_at,
    ingredientName: row.ingredients?.name,
  };
}

export async function fetchStockMoves(options: {
  venueId: string;
  ingredientId?: string;
  limit?: number;
}): Promise<StockMove[]> {
  const supabase = await browserClient();
  let query = supabase
    .from("stock_moves")
    .select(
      "id, venue_id, ingredient_id, type, qty_delta, unit_cost, reason, note, sale_id, user_id, undone, created_at, ingredients ( name )"
    )
    .eq("venue_id", options.venueId)
    .order("created_at", { ascending: false })
    .limit(options.limit ?? 50);

  if (options.ingredientId) {
    query = query.eq("ingredient_id", options.ingredientId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => mapMove(row as Parameters<typeof mapMove>[0]));
}

export type RestockLineInput = {
  ingredientId: string;
  qty: number;
  min?: number;
  unitCost?: number | null;
  /** Place the restocked qty goes to (null = Bez mesta). */
  location?: string | null;
};

export async function applyRestock(options: {
  venueId: string;
  lines: RestockLineInput[];
  userId?: string | null;
  updatePrices?: boolean;
  /** When set, block creating brand-new stock rows past this cap. */
  maxStockItems?: number;
}): Promise<void> {
  const supabase = await browserClient();
  const lines = options.lines.filter((line) => line.qty > 0);
  if (lines.length === 0) throw new Error("empty");
  const prices = options.updatePrices
    ? lines.filter((line) => line.unitCost != null).map((line) =>
        restockIngredientPriceSchema.parse({
          ingredientId: line.ingredientId,
          newPrice: line.unitCost,
        })
      )
    : [];

  if (lines.some((line) => line.unitCost != null)) {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error("UNAUTHORIZED");
    const { data, error } = await supabase.rpc("get_entitlements", { p_user_id: user.id });
    if (error) throw error;
    if (!entitlementSchema.safeParse(data).data?.features.stockRestock) throw new Error("UPGRADE_REQUIRED");
  }

  if (
    options.maxStockItems != null &&
    Number.isFinite(options.maxStockItems)
  ) {
    const { data: existingLevels, error: existingError } = await supabase
      .from("stock_levels")
      .select("ingredient_id")
      .eq("venue_id", options.venueId);
    if (existingError) throw existingError;

    const existingIds = new Set(
      (existingLevels ?? []).map((row) => row.ingredient_id as string)
    );
    const newIds = new Set(
      lines
        .map((line) => line.ingredientId)
        .filter((id) => id && !existingIds.has(id))
    );
    if (existingIds.size + newIds.size > options.maxStockItems) {
      throw new Error(
        `FREE_LIMIT_STOCK_ITEMS: maximum ${options.maxStockItems} stock items per venue`
      );
    }
  }

  const priceByIngredient = new Map(prices.map((price) => [price.ingredientId, price]));

  // One transaction server-side: qty = qty + delta, stock_moves and price updates.
  const { error } = await supabase.rpc("apply_stock_restock", {
    p_venue_id: options.venueId,
    p_lines: lines.map((line) => {
      const price = priceByIngredient.get(line.ingredientId);
      priceByIngredient.delete(line.ingredientId);
      return {
        ingredient_id: line.ingredientId,
        qty: line.qty,
        min_qty: line.min != null && Number.isFinite(line.min) ? line.min : null,
        unit_cost: line.unitCost ?? null,
        // "none" = explicitly Bez mesta, so the qty lands in that bucket.
        location: toStorageLocation(line.location) ?? "none",
        new_price: price?.newPrice ?? null,
        price_note: price?.note ?? null,
      };
    }),
  });
  if (error) throw rpcError(error);
}

export async function applySale(options: {
  venueId: string;
  lines: SaleDeductionLine[];
  userId?: string | null;
  allowNegative?: boolean;
}): Promise<{ saleId: string }> {
  const supabase = await browserClient();
  if (options.lines.length === 0) throw new Error("empty");

  if (!options.allowNegative) {
    const negatives = options.lines.filter((line) => line.after < 0);
    if (negatives.length > 0) {
      throw new Error("negative");
    }
  }

  // Server decrements qty atomically and rejects (whole sale) when stock
  // would go negative and allowNegative is false.
  const { data, error } = await supabase.rpc("apply_stock_sale", {
    p_venue_id: options.venueId,
    p_lines: options.lines.map((line) => ({
      ingredient_id: line.ingredientId,
      qty: line.qty,
      unit_cost: line.unitCost ?? null,
    })),
    p_allow_negative: Boolean(options.allowNegative),
  });
  if (error) throw rpcError(error);
  const saleId = String(data);

  return { saleId };
}

/**
 * Mirror a manual sale into recipe_sales (Tabla food cost source).
 * Server derives price (selling_price_net) and the Belgrade date; the client
 * only sends recipe ids + portions for an existing stock sale.
 */
export async function recordSaleRecipes(options: {
  venueId: string;
  saleId: string;
  portions: Record<string, number>;
}): Promise<number> {
  const lines = Object.entries(options.portions)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([recipeId, count]) => ({ recipe_id: recipeId, portions: count }));
  if (lines.length === 0) return 0;
  const supabase = await browserClient();
  const { data, error } = await supabase.rpc("record_manual_sale", {
    p_venue_id: options.venueId,
    p_sale_id: options.saleId,
    p_lines: lines,
  });
  if (error) throw error;
  return Number(data) || 0;
}

/** Flag manual recipe_sales rows of a sale as undone (POS rows untouched). */
export async function undoSaleRecipes(options: {
  venueId: string;
  saleId: string;
}): Promise<void> {
  const supabase = await browserClient();
  const { error } = await supabase.rpc("undo_manual_sale", {
    p_venue_id: options.venueId,
    p_sale_id: options.saleId,
  });
  if (error) throw error;
}

/**
 * Best-effort wrappers used after the stock sale / stock undo succeeded.
 * They never throw (the stock change stands and must not be retried), but a
 * failure is logged so it is visible in the browser console / log capture.
 */
export async function mirrorSaleRecipes(options: Parameters<typeof recordSaleRecipes>[0]): Promise<boolean> {
  try {
    await recordSaleRecipes(options);
    return true;
  } catch (error) {
    console.error("[stock:sale] recipe_sales mirror failed", { saleId: options.saleId, error });
    return false;
  }
}

export async function unmirrorSaleRecipes(options: Parameters<typeof undoSaleRecipes>[0]): Promise<boolean> {
  try {
    await undoSaleRecipes(options);
    return true;
  } catch (error) {
    console.error("[stock:sale-undo] recipe_sales undo failed", { saleId: options.saleId, error });
    return false;
  }
}

export async function undoSale(options: {
  venueId: string;
  saleId: string;
}): Promise<void> {
  // Claims the live moves and restores stock in one transaction; a repeated
  // undo is a no-op.
  const { error } = await (await browserClient()).rpc("undo_stock_sale", {
    p_venue_id: options.venueId,
    p_sale_id: options.saleId,
  });
  if (error) throw rpcError(error);
}

export async function applyWriteOff(options: {
  venueId: string;
  ingredientId: string;
  qty: number;
  reason: WriteOffReason;
  note?: string;
  userId?: string | null;
  unitCost?: number;
}): Promise<void> {
  if (options.qty <= 0) throw new Error("empty");
  const { error } = await (await browserClient()).rpc("record_stock_adjustment", {
    p_venue_id: options.venueId,
    p_type: "otpis",
    p_lines: [{
      ingredient_id: options.ingredientId,
      qty: options.qty,
      reason: options.reason,
      note: options.note,
      unit_cost: options.unitCost,
    }],
  });
  if (error) throw error;
}

export type InventoryLineInput = {
  ingredientId: string;
  counted: number;
  unitCost?: number;
};

export async function applyInventory(options: {
  venueId: string;
  lines: InventoryLineInput[];
  userId?: string | null;
}): Promise<void> {
  if (options.lines.length === 0) throw new Error("empty");
  const { error } = await (await browserClient()).rpc("record_stock_adjustment", {
    p_venue_id: options.venueId,
    p_type: "korekcija",
    p_lines: options.lines.map((line) => ({
      ingredient_id: line.ingredientId,
      qty: line.counted,
      unit_cost: line.unitCost,
    })),
  });
  if (error) throw error;
}

export async function removeStockLevel({ venueId, levelId }: {
  venueId: string;
  levelId: string;
}): Promise<void> {
  const { error } = await (await browserClient())
    .from("stock_levels")
    .delete()
    .eq("venue_id", venueId)
    .eq("id", levelId);
  if (error) throw error;
}

export async function updateStockMin(options: {
  levelId: string;
  min: number;
}): Promise<void> {
  const supabase = await browserClient();
  const { error } = await supabase
    .from("stock_levels")
    .update({ min_qty: Math.max(0, options.min) })
    .eq("id", options.levelId);
  if (error) throw error;
}

/** Merge ingredients + stock_levels into display rows. */
export function mergeStockRows(options: {
  venueId: string;
  ingredients: Array<{
    id: string;
    name: string;
    unit: StockRow["unit"];
    price: number;
    supplierName?: string | null;
  }>;
  levels: Array<{
    id: string;
    venue_id: string;
    ingredient_id: string;
    qty: number | string;
    min_qty: number | string;
    used_today: number | string;
    used_on: string;
    storage_location?: string | null;
    stock_level_locations?: Array<{ location: string | null; qty: number | string }> | null;
  }>;
}): StockRow[] {
  const byIngredient = new Map(
    options.levels.map((level) => [level.ingredient_id, level])
  );
  const today = belgradeToday();

  return options.ingredients.map((ing) => {
    const level = byIngredient.get(ing.id);
    if (!level) {
      return {
        id: `virtual-${ing.id}`,
        venueId: options.venueId,
        ingredientId: ing.id,
        name: ing.name,
        unit: ing.unit,
        qty: 0,
        min: 0,
        price: ing.price,
        usedToday: 0,
        usedOn: today,
        hasLevel: false,
        location: null,
        supplierName: ing.supplierName ?? null,
      };
    }
    return {
      id: level.id,
      venueId: level.venue_id,
      ingredientId: level.ingredient_id,
      name: ing.name,
      unit: ing.unit,
      qty: num(level.qty),
      min: num(level.min_qty),
      price: ing.price,
      usedToday: num(level.used_today),
      usedOn: level.used_on,
      hasLevel: true,
      location: toStorageLocation(level.storage_location),
      places: toStockPlaces(level.stock_level_locations),
      supplierName: ing.supplierName ?? null,
    };
  });
}
