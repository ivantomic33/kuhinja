import { mergeStockRows } from "./actions";
import type { StockRow } from "./types";
import { buildVariance, type VarianceRpcRow } from "./variance";
import { TREBOVANJE_INGREDIENTS_CAP } from "@/lib/recipes/list-params";

// Dynamic so the stock page's first-load JS does not include supabase-js.
const browserClient = async () => (await import("@/lib/supabase/client")).createClient();

export function keepStockSnapshot(current: StockRow[], incoming: StockRow[]) {
  if (current.length !== incoming.length) return incoming;

  const unchanged = current.every((row, index) => {
    const next = incoming[index];
    return row.id === next.id && row.venueId === next.venueId &&
      row.ingredientId === next.ingredientId && row.name === next.name && row.unit === next.unit &&
      row.qty === next.qty && row.min === next.min && row.price === next.price &&
      row.usedToday === next.usedToday && row.usedOn === next.usedOn && row.hasLevel === next.hasLevel &&
      (row.location ?? null) === (next.location ?? null) &&
      JSON.stringify(row.places ?? []) === JSON.stringify(next.places ?? []) && (row.supplierName ?? null) === (next.supplierName ?? null);
  });
  return unchanged ? current : incoming;
}

export function supplierNameOf(value: unknown): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  const name = row && typeof row === "object" ? (row as { name?: unknown }).name : null;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export async function fetchStockRows(venueId: string) {
  const supabase = await browserClient();
  const { data: venueData, error: venueError } = await supabase.from("venues")
    .select("workspace_id").eq("id", venueId).maybeSingle();
  if (venueError) throw venueError;
  const venue = venueData as unknown as { workspace_id: string } | null;
  if (!venue) throw new Error("Lokal nije dostupan.");
  const { data, error } = await supabase.from("ingredients")
    .select("id, name, unit, price, supplier:suppliers(name), stock_levels(id, venue_id, ingredient_id, qty, min_qty, used_today, used_on, storage_location, stock_level_locations(location, qty))")
    .eq("workspace_id" as "id", venue.workspace_id)
    .eq("stock_levels.venue_id", venueId)
    .order("name")
    .limit(TREBOVANJE_INGREDIENTS_CAP);
  if (error) throw error;
  return mergeStockRows({
    venueId,
    ingredients: data.map(({ id, name, unit, price, supplier }) => ({ id, name, unit, price: Number(price) || 0, supplierName: supplierNameOf(supplier) })),
    levels: data.flatMap((ingredient) => ingredient.stock_levels),
  });
}

export async function fetchVariance(venueId: string) {
  const { data, error } = await (await browserClient()).rpc("consumption_variance" as never, { p_venue_id: venueId } as never);
  if (error) throw error;
  return buildVariance((data ?? []) as VarianceRpcRow[]);
}
