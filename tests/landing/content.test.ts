import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { PricingTable, annualSavings } from "@/components/marketing/PricingTable";
import { SocialProof } from "@/components/marketing/SocialProof";
import { formatDin, LIST_PRICE_RSD } from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";

const monthly = { label: "25,00 EUR", amount: "25.00", currency: "EUR" };
const yearly = { label: "240,00 EUR", amount: "240.00", currency: "EUR" };

it("shows a positive annual saving and omits a loss, zero or a different currency", () => {
  expect(annualSavings(monthly, yearly)).toBe(20);
  expect(annualSavings(monthly, { ...yearly, amount: "301.00" })).toBeNull();
  expect(annualSavings(monthly, { ...yearly, amount: "300.00" })).toBeNull();
  expect(annualSavings(monthly, { ...yearly, currency: "RSD" })).toBeNull();
});

it("renders a plan price and checkout destination without a popularity claim", () => {
  const html = renderToStaticMarkup(createElement(PricingTable, {
    plans: [{
      key: "starter",
      name: "Starter",
      features: ["Raspored smena"],
      prices: { monthly, yearly },
      checkoutAvailable: { monthly: true, yearly: true },
    }],
  }));
  expect(html).toContain("25,00 EUR");
  expect(html).toContain("/checkout?plan_key=starter&amp;interval=monthly");
  expect(html).not.toContain("Najpopularnije");
});

it("omits unapproved testimonials and hides the empty section", () => {
  const testimonial = { quote: "Primer svedočenja", attribution: "Test" };
  expect(renderToStaticMarkup(createElement(SocialProof, { testimonials: [testimonial] }))).toBe("");
  expect(renderToStaticMarkup(createElement(SocialProof, {
    testimonials: [{ ...testimonial, approvedAt: "2026-11-24" }],
  }))).toContain(testimonial.quote);
});

it("landing FAQ lists list prices and omits a popularity claim", () => {
  const html = renderToStaticMarkup(createElement(LandingFaq));
  const priceAnswer = sr.marketing.landing.faq.find(
    (item) => item.question === "Koliko košta TreuPlate?",
  )!.answer;
  expect(html).toContain("Koliko košta TreuPlate?");
  expect(html).toContain(priceAnswer);
  expect(priceAnswer).toContain(formatDin(0));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.starter));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.pro));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.team));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.business));
  expect(priceAnswer).toContain("10 meseci, a 2 su gratis");
  expect(html).not.toContain("Najpopularnije");
});

it("forbids Najpopularnije on / and uses Izaberi {Plan} guest CTAs", () => {
  const root = process.cwd();
  const landing = [
    readFileSync(resolve(root, "app/(marketing)/page.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/LandingPricing.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/PlanCard.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/LandingHero.tsx"), "utf8"),
  ].join("\n");
  expect(landing).not.toContain("Najpopularnije");

  const html = renderToStaticMarkup(createElement(LandingPricing));
  expect(html).not.toContain("Najpopularnije");
  expect(html).toContain("Izaberi Starter");
  expect(html).toContain("Izaberi Pro");
  expect(html).toContain("Izaberi Team");
  expect(html).toContain("Izaberi Business");
  expect(html).toContain(formatDin(LIST_PRICE_RSD.starter));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.pro));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.team));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.business));
});
