import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getEntitlements, type PlanId } from "@/lib/plan/entitlements";
import { buildVariance, type VarianceResult, type VarianceRpcRow } from "@/lib/stock/variance";
import { belgradeDateString } from "@/lib/waste/period";
import { briefAddDays } from "./brief";

/** Server-only extras for the Jutarnji brief (everything else is already on the Tabla). */
export type BriefExtras = {
  /** Net waste cost (din) for yesterday in Europe/Belgrade; null = locked or unavailable. */
  wasteYesterday: number | null;
  /** Flagged odstupanja from a popis in the last 7 days; null = locked or unavailable. */
  variance: VarianceResult[] | null;
};

const VARIANCE_RECENT_MS = 7 * 86_400_000;

async function loadVariance(supabase: SupabaseClient, venueId: string, now: Date): Promise<VarianceResult[] | null> {
  // security invoker RPC: stock_moves RLS applies.
  const { data, error } = await supabase.rpc("consumption_variance", { p_venue_id: venueId });
  if (error) return null;
  const since = now.getTime() - VARIANCE_RECENT_MS;
  return buildVariance((data ?? []) as VarianceRpcRow[])
    .filter((row) => row.level !== "ok" && Date.parse(row.countedAt) >= since);
}

export async function loadBriefExtras(
  supabase: SupabaseClient,
  workspaceId: string | null,
  plan: Promise<PlanId>,
  venueId: string | null,
  now = new Date(),
): Promise<BriefExtras> {
  const entitlements = getEntitlements(await plan);
  const variance = venueId && entitlements.stockInventory
    ? loadVariance(supabase, venueId, now).catch(() => null)
    : null;
  return { wasteYesterday: await loadWasteYesterday(supabase, workspaceId, entitlements.wasteLog, now), variance: await variance };
}

async function loadWasteYesterday(
  supabase: SupabaseClient,
  workspaceId: string | null,
  enabled: boolean,
  now: Date,
): Promise<number | null> {
  if (!workspaceId || !enabled) return null;
  const yesterday = briefAddDays(belgradeDateString(now), -1);
  // security invoker RPC: membership + waste_log feature are re-checked in SQL.
  const { data, error } = await supabase.rpc("waste_report_summary", {
    p_workspace_id: workspaceId,
    p_from: yesterday,
    p_to: yesterday,
  });
  if (error) return null;
  const net = Number((data as { total_net?: unknown } | null)?.total_net);
  return Number.isFinite(net) ? net : null;
}
