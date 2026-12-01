import { hasMinRole } from "@/lib/auth/permissions";
import { formatDin, LIST_PRICE_RSD } from "@/lib/billing/list-prices";
import { getEntitlements, type PlanId } from "@/lib/plan/entitlements";
import { loadPlanUsage, type PlanUsageRow } from "@/lib/plan/usage-server";
import { requireActionUser } from "@/lib/server/action";
import { getSettingsVenues } from "@/lib/settings/venue-server";
import type { PlanDetails } from "@/lib/supabase/plan";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { getWorkspaceSeatCount, resolveActiveWorkspace } from "@/lib/workspace/server";

export type BillingSummary = {
  details: PlanDetails;
  plan: PlanId;
  paid: boolean;
  /** Billing actions are manager+ (chef reads only). */
  canManage: boolean;
  renewalIso: string | null;
  priceLabel: string | null;
  usage: PlanUsageRow[];
};

/** `dd.mm.yyyy.` in Europe/Belgrade (Premium lead "obnova {dd.mm.yyyy.}"). */
export function formatDotDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}.`;
}

/** Monthly list price of a plan; null for Free. */
export function planListPrice(plan: PlanId): number | null {
  return plan in LIST_PRICE_RSD ? LIST_PRICE_RSD[plan as keyof typeof LIST_PRICE_RSD] : null;
}

/** Shared loader for Premium (§9.11) and Podešavanja · Paket i naplata. */
export async function loadBillingSummary(): Promise<BillingSummary> {
  const [details, active, venues, auth] = await Promise.all([
    getPlanDetails(),
    resolveActiveWorkspace(),
    getSettingsVenues(),
    requireActionUser(),
  ]);
  const plan = details.plan;
  const price = planListPrice(plan);
  const ctx = "error" in auth ? null : auth;
  const seats = ctx && active ? await getWorkspaceSeatCount(ctx, active.workspaceId) : null;
  const usage = ctx
    ? await loadPlanUsage({
        supabase: ctx.supabase,
        plan,
        venueId: venues[0]?.id ?? null,
        members: seats === null ? null : { used: seats, max: getEntitlements(plan).maxMembers },
      })
    : [];
  return {
    details,
    plan,
    paid: price !== null,
    canManage: active ? hasMinRole(active.role, "manager") : false,
    renewalIso: price !== null ? details.currentPeriodEnd ?? details.planExpiresAt : null,
    priceLabel: price !== null ? formatDin(price) : null,
    usage,
  };
}
