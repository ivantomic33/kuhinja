import type { PlanKey } from "@/supabase/functions/_shared/entitlements";
import { PLANS } from "./plans";
import { getEntitlements, normalizePlanId } from "@/lib/plan/entitlements";

/** Seat caps are projected from the shared entitlement matrix. */
export const MEMBER_LIMITS = {
  free: getEntitlements("free").maxMembers,
  starter: getEntitlements("starter").maxMembers,
  pro: getEntitlements("pro").maxMembers,
  team: getEntitlements("team").maxMembers,
  business: getEntitlements("business").maxMembers,
} satisfies Record<PlanKey, number>;

export function getMemberLimitForPlan(plan: PlanKey | string | null | undefined): number {
  return getEntitlements(normalizePlanId(plan)).maxMembers;
}

export function memberLimitFromEntitlements(
  limits: { members?: number | null } | null | undefined,
  plan?: PlanKey | string | null,
): number {
  if (typeof limits?.members === "number" && Number.isFinite(limits.members)) {
    return limits.members;
  }
  return getMemberLimitForPlan(plan ?? "free");
}

/** Ensure plans.limits exposes members from the same source. */
export function plansMemberLimit(plan: keyof typeof PLANS): number {
  const limit = PLANS[plan].limits.members;
  if (typeof limit === "number") return limit;
  return getMemberLimitForPlan(plan);
}
