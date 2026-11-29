import { describe, expect, it } from "vitest";
import { getEntitlements, normalizePlanId, planRank } from "./entitlements";
import { PLANS } from "@/lib/billing/plans";
import { getMemberLimitForPlan } from "@/lib/billing/member-limits";
import { entitlementSchema } from "@/lib/billing/entitlements";
import { normalizeBillingPlan } from "@/supabase/functions/_shared/entitlements";
import { checkoutIntent, checkoutReturnPath } from "@/lib/billing/checkout-intent";

describe("five-plan entitlement matrix", () => {
  it.each([
    ["free", 0, 1, 1, false, false],
    ["starter", 1, 3, 1, true, false],
    ["pro", 2, 10, 1, true, true],
    ["team", 3, 15, 1, true, true],
    ["business", 4, 25, Infinity, true, true],
  ] as const)("%s shares limits and features across consumers", (plan, rank, members, locations, allergens, proPlus) => {
    const flags = getEntitlements(plan);
    expect(planRank(plan)).toBe(rank);
    expect(flags).toMatchObject({ maxMembers: members, maxLocations: locations, allergens, posImport: proPlus, accountingNorms: proPlus });
    expect(getMemberLimitForPlan(plan)).toBe(members);
    expect(PLANS[plan].limits).toMatchObject({ members, locations });
    expect(PLANS[plan].features).toMatchObject({ allergens, pos_import: proPlus, accounting_norms: proPlus });
  });

  it.each([
    ["free", false, false],
    ["starter", true, false],
    ["pro", true, false],
    ["team", true, true],
    ["business", true, true],
  ] as const)("%s multiUser aligns with seats; roles stay Team+", (plan, multiUser, roles) => {
    expect(getEntitlements(plan)).toMatchObject({ multiUser, roles, stockMoveAudit: roles });
  });

  it("normalizes legacy input without retaining a sixth plan", () => {
    expect(Object.keys(PLANS)).toEqual(["free", "starter", "pro", "team", "business"]);
    expect(normalizeBillingPlan("advanced")).toBe("business");
    expect(normalizePlanId("advanced")).toBe("business");
    expect(normalizeBillingPlan("unknown")).toBeNull();
    expect(normalizeBillingPlan({ plan: "business" })).toBeNull();
    expect(getMemberLimitForPlan("advanced")).toBe(25);
    expect(checkoutIntent.parse({ plan_key: "advanced", interval: "monthly" }).plan_key).toBe("business");
    expect(checkoutReturnPath("/checkout?plan_key=advanced&interval=yearly")).toBe("/checkout?plan_key=business&interval=yearly");
    const response = { plan: "advanced", status: "active", features: PLANS.business.features,
      limits: { ...PLANS.business.limits, recipes: null, ingredients: null, templates: null, timers: null, stockItems: null, locations: null },
      trial_ends_at: null, grace: false };
    expect(entitlementSchema.parse(response).plan).toBe("business");
    expect(entitlementSchema.safeParse({ ...response, plan: "unknown" }).success).toBe(false);
  });
});
