import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PricingTiers } from "@/components/billing/PricingTiers";
import { formatDin, LIST_PRICE_RSD } from "@/lib/billing/list-prices";
import type { Tier } from "@/lib/billing/tiers";
import { sr } from "@/lib/i18n/sr";

vi.mock("@/lib/billing/paddle-browser", () => ({
  previewPrices: () => new Promise(() => {}),
}));

const tiers: Tier[] = [
  {
    key: "starter",
    name: "Starter",
    description: "Starter",
    features: ["Raspored"],
    priceId: { month: "pri_starter_month", year: "pri_starter_year" },
  },
  {
    key: "pro",
    name: "Pro",
    description: "Pro",
    featured: true,
    features: ["Inventura"],
    priceId: { month: "pri_pro_month", year: "pri_pro_year" },
  },
  {
    key: "team",
    name: "Team",
    description: "Team",
    features: ["Uloge"],
    priceId: { month: "pri_team_month", year: "pri_team_year" },
  },
  {
    key: "business",
    name: "Business",
    description: "Business",
    features: ["Više lokala"],
    priceId: { month: "pri_business_month", year: "pri_business_year" },
  },
];

describe("PricingTiers first paint", () => {
  it("shows list prices and keeps paid CTAs enabled while preview is unresolved", () => {
    const html = renderToStaticMarkup(createElement(PricingTiers, { tiers }));

    expect(html).toContain(formatDin(LIST_PRICE_RSD.starter));
    expect(html).toContain(formatDin(LIST_PRICE_RSD.pro));
    expect(html).toContain(formatDin(LIST_PRICE_RSD.team));
    expect(html).toContain(formatDin(LIST_PRICE_RSD.business));
    expect(html).not.toContain("…");

    for (const name of ["Starter", "Pro", "Team", "Business"] as const) {
      expect(html).toContain(sr.marketing.landing.selectPlan(name));
      expect(html).not.toMatch(new RegExp(`disabled[^>]*>${name}`));
      expect(html).not.toMatch(new RegExp(`disabled[^>]*>Izaberi ${name}`));
    }
  });

  it("guest paid CTAs stay Izaberi {Plan} when a price ID exists", () => {
    const html = renderToStaticMarkup(
      createElement(PricingTiers, { tiers, guest: true, requireAuth: true }),
    );

    expect(html).toContain("Izaberi Starter");
    expect(html).toContain("Izaberi Pro");
    expect(html).toContain("Izaberi Team");
    expect(html).toContain("Izaberi Business");
    expect(html).toContain(formatDin(LIST_PRICE_RSD.pro));
    expect(html).not.toContain("…");
  });
});
