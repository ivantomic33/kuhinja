import type { createClient } from "@/lib/supabase/server";
import { loadActiveVenueId } from "@/lib/trebovanje/load";
import type { ShiftShortage } from "@/components/shift/ShiftChecklist";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * "Fali za danas" (§9.5): cook_shortages (any member, no prices) for the
 * active venue — below-minimum stock plus pending cook requests.
 */
export async function loadShiftShortages(supabase: ServerClient, workspaceId: string): Promise<ShiftShortage[]> {
  const venueId = await loadActiveVenueId(supabase, workspaceId);
  if (!venueId) return [];
  const { data, error } = await supabase.rpc("cook_shortages" as never, { p_venue_id: venueId } as never);
  if (error) return [];
  return mapShortages((data ?? []) as Array<Record<string, unknown>>);
}

export function mapShortages(rows: Array<Record<string, unknown>>): ShiftShortage[] {
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return rows.slice(0, 8).map((row) => ({
    ingredientId: String(row.ingredient_id),
    name: String(row.name ?? ""),
    unit: String(row.unit ?? ""),
    qty: row.status === "zahtev" ? num(row.qty) : row.status === "nestalo" ? 0 : num(row.qty),
    status: row.status === "nestalo" || row.status === "zahtev" ? row.status : "nisko",
  }));
}
