import type { Metadata } from "next";
import { PopisWorkspace } from "@/components/stock/PopisWorkspace";
import { getEntitlements } from "@/lib/plan/entitlements";
import { TREBOVANJE_INGREDIENTS_CAP } from "@/lib/recipes/list-params";
import { mergeStockRows } from "@/lib/stock/actions";
import { supplierNameOf } from "@/lib/stock/read";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { requirePageRole } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Popis" };

/** Popis: count the real stock and write corrections (record_stock_adjustment, type korekcija). */
export default async function PopisPage() {
  const workspace = await requirePageRole("chef");
  const workspaceId = workspace?.workspaceId ?? "00000000-0000-0000-0000-000000000000";
  const supabase = await createClient();
  const [user, plan, venuesRes, ingredientsRes] = await Promise.all([
    getServerUser(),
    readWorkspacePlan(supabase, workspaceId),
    supabase
      .from("venues")
      .select("id, stock_levels(id, venue_id, ingredient_id, qty, min_qty, used_today, used_on, storage_location, stock_level_locations(location, qty))")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("ingredients")
      .select("id, name, unit, price, supplier:suppliers(name)")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true })
      .limit(TREBOVANJE_INGREDIENTS_CAP),
  ]);

  const venue = venuesRes.data?.[0];
  const entitlements = getEntitlements(plan);
  const rows = venue
    ? mergeStockRows({
        venueId: venue.id,
        ingredients: (ingredientsRes.data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          unit: row.unit,
          price: Number(row.price) || 0,
          supplierName: supplierNameOf(row.supplier),
        })),
        levels: venue.stock_levels ?? [],
      })
    : [];

  // A count with no difference writes no move, so this can lag; the client also remembers its own last save.
  const last = venue
    ? await supabase
        .from("stock_moves")
        .select("created_at")
        .eq("venue_id", venue.id)
        .eq("type", "korekcija")
        .eq("reason", "inventura")
        .eq("undone", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : null;

  return (
    <PopisWorkspace
      venueId={venue?.id ?? null}
      initialRows={rows}
      lastPopisAt={last?.data?.created_at ?? null}
      locked={!entitlements.stockInventory}
      userId={entitlements.stockMoveAudit ? user?.id ?? null : null}
      loadError={Boolean(venuesRes.error || ingredientsRes.error)}
    />
  );
}
