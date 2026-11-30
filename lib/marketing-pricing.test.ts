import { describe, expect, it } from "vitest";
import { PLANS, planPrice } from "@/components/marketing/PlanCard";
import { LANDING_FAQ_ITEMS } from "@/content/faq";
import {
  formatDin,
  LIST_PRICE_RSD,
  monthlyEquivalentOfYearly,
  yearlyListPrice,
} from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";
import { FREE_MAX_INGREDIENTS, FREE_MAX_RECIPES } from "@/lib/plan/entitlements";

describe("marketing pricing", () => {
  it("exposes five plans in Free → Business order", () => {
    expect(PLANS.map((plan) => plan.id)).toEqual([
      "free",
      "starter",
      "pro",
      "team",
      "business",
    ]);
  });

  it("marks Pro as the single recommended plan", () => {
    expect(PLANS.filter((plan) => plan.popular).map((plan) => plan.id)).toEqual(["pro"]);
  });

  it("cards use the same RSD list prices for both billing periods", () => {
    expect(planPrice({ id: "pro", name: "Pro", priceMonthly: LIST_PRICE_RSD.pro }, false)).toBe(
      `${formatDin(LIST_PRICE_RSD.pro)} din/mes`,
    );
    expect(planPrice(PLANS.find((plan) => plan.id === "starter")!, false)).toBe(
      `${formatDin(LIST_PRICE_RSD.starter)} din/mes`,
    );
    expect(planPrice(PLANS.find((plan) => plan.id === "business")!, true)).toContain(
      formatDin(monthlyEquivalentOfYearly("business")),
    );
    expect(planPrice(PLANS.find((plan) => plan.id === "team")!, true)).toContain(
      formatDin(yearlyListPrice("team")),
    );
  });

  it("landing FAQ price answer uses list prices and free caps", () => {
    const answer = LANDING_FAQ_ITEMS.find(
      (item) => item.question === "Koliko košta TreuPlate?",
    )?.answer;
    expect(answer).toContain(
      `Free plan je besplatan zauvek (${formatDin(0)} din), sa ${FREE_MAX_RECIPES} recepata i ${FREE_MAX_INGREDIENTS} sastojaka.`,
    );
    expect(answer).toContain(`Starter je ${formatDin(LIST_PRICE_RSD.starter)} din/mes`);
    expect(answer).toContain(`Pro ${formatDin(LIST_PRICE_RSD.pro)} din/mes`);
    expect(answer).toContain(`Team ${formatDin(LIST_PRICE_RSD.team)} din/mes`);
    expect(answer).toContain(`Business ${formatDin(LIST_PRICE_RSD.business)} din/mes`);
    expect(answer).toContain("10 meseci, a 2 su gratis");
  });

  it("paid plan CTA is Izaberi {Plan}, not a sign-in prompt", () => {
    expect(sr.marketing.landing.selectPlan("Pro")).toBe("Izaberi Pro");
    expect(sr.marketing.landing.selectPlan("Starter")).toBe("Izaberi Starter");
    expect(sr.auth.signInForPlan).not.toBe(sr.marketing.landing.selectPlan("Pro"));
  });
});
