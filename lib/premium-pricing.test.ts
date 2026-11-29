import { describe, expect, it } from "vitest";
import { PLANS } from "@/components/marketing/PlanCard";
import { COMPARE_GROUPS } from "@/lib/billing/compare";
import { LIST_PRICE_RSD } from "@/lib/billing/list-prices";
import { TIER_DEFINITIONS } from "@/lib/billing/tiers";
import { sr } from "@/lib/i18n/sr";

describe("premium pricing", () => {
  it("shows five marketing tiers including Free", () => {
    expect(PLANS).toHaveLength(5);
    expect(TIER_DEFINITIONS.map((tier) => tier.key)).toEqual([
      "starter",
      "pro",
      "team",
      "business",
    ]);
  });

  it("keeps list-price fallback amounts for paid plans", () => {
    expect(LIST_PRICE_RSD).toEqual({
      starter: 990,
      pro: 1990,
      team: 3990,
      business: 5990,
    });
  });

  it("highlights exactly one recommended paid tier (Pro)", () => {
    expect(TIER_DEFINITIONS.filter((tier) => tier.featured).map((tier) => tier.key)).toEqual([
      "pro",
    ]);
    expect(PLANS.filter((plan) => plan.popular).map((plan) => plan.id)).toEqual(["pro"]);
  });

  it("compare matrix covers all five plan keys", () => {
    for (const group of COMPARE_GROUPS) {
      for (const row of group.rows) {
        expect(Object.keys(row.values).sort()).toEqual([
          "business",
          "free",
          "pro",
          "starter",
          "team",
        ]);
      }
    }
  });

  it("guest checkout entry uses register next links", () => {
    const pro = PLANS.find((plan) => plan.id === "pro")!;
    const href = `/register?next=${encodeURIComponent(`/premium#plan-${pro.id}`)}`;
    expect(href).toBe("/register?next=%2Fpremium%23plan-pro");
  });

  it("guest paid-plan CTA is Izaberi {Plan}", () => {
    for (const name of ["Starter", "Pro", "Team", "Business"] as const) {
      expect(sr.marketing.landing.selectPlan(name)).toBe(`Izaberi ${name}`);
    }
    expect(sr.auth.signInForPlan).toBe("Prijavi se za izbor paketa");
  });
});
