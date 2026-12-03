import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getEntitlements, type PlanId } from "@/lib/plan/entitlements";
import { belgradeDateString } from "@/lib/waste/period";
import { briefAddDays } from "./brief";

/** Server-only extras for the Jutarnji brief (everything else is already on the Tabla). */
export type BriefExtras = {
  /** Net waste cost (din) for yesterday in Europe/Belgrade; null = locked or unavailable. */
  wasteYesterday: number | null;
};

export async function loadBriefExtras(
  supabase: SupabaseClient,
  workspaceId: string | null,
  plan: Promise<PlanId>,
  now = new Date(),
): Promise<BriefExtras> {
  if (!workspaceId || !getEntitlements(await plan).wasteLog) return { wasteYesterday: null };
  const yesterday = briefAddDays(belgradeDateString(now), -1);
  // security invoker RPC: membership + waste_log feature are re-checked in SQL.
  const { data, error } = await supabase.rpc("waste_report_summary", {
    p_workspace_id: workspaceId,
    p_from: yesterday,
    p_to: yesterday,
  });
  if (error) return { wasteYesterday: null };
  const net = Number((data as { total_net?: unknown } | null)?.total_net);
  return { wasteYesterday: Number.isFinite(net) ? net : null };
}
