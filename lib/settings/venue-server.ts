import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { VENUE_TARGET_COLUMNS, venueFoodCostTarget, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";
import { getEntitlements, isUnlimited, PLAN_IDS, type PlanId } from "@/lib/plan/entitlements";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

export type SettingsVenue = { id: string; name: string; target: VenueFoodCostTarget; poTemplate: string | null };

/** Venues of the active workspace, oldest first (first = active venue, same rule as Tabla). */
export const getSettingsVenues = cache(async (): Promise<SettingsVenue[]> => {
  const [supabase, active] = await Promise.all([createClient(), resolveActiveWorkspace()]);
  let query = supabase.from("venues").select(`id, name, po_message_template, ${VENUE_TARGET_COLUMNS}`).order("created_at", { ascending: true }).limit(50);
  if (active) query = query.eq("workspace_id", active.workspaceId);
  const { data, error } = await query;
  if (error || !data) return [];
  return (data as Array<{ id: string; name: string | null; po_message_template?: string | null; target_food_cost_min_pct?: unknown; target_food_cost_max_pct?: unknown }>).map((row) => ({
    id: row.id,
    name: row.name ?? "",
    target: venueFoodCostTarget(row),
    poTemplate: row.po_message_template ?? null,
  }));
});

/** Lowest plan with unlimited venues ("Otključaj sa Business"), derived from entitlements. */
export function multiVenuePlan(): PlanId {
  return PLAN_IDS.find((plan) => isUnlimited(getEntitlements(plan).maxLocations)) ?? PLAN_IDS[PLAN_IDS.length - 1];
}

/** Lowest plan that seats more than one person ("Otključaj sa Pro"). */
export function teamPlan(): PlanId {
  return PLAN_IDS.find((plan) => getEntitlements(plan).maxMembers > 1) ?? PLAN_IDS[1];
}
