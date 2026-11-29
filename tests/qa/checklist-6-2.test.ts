import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import nextConfig from "@/next.config";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { metadata as home } from "@/app/(marketing)/page";
import { metadata as premium } from "@/app/premium/page";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { featuresForSurface, PLANS } from "@/components/marketing/PlanCard";
import { TIER_DEFINITIONS } from "@/lib/billing/tiers";
import { posImportSr } from "@/lib/i18n/pos-import";
import { sr } from "@/lib/i18n/sr";

const root = process.cwd();
function read(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}

beforeEach(() => {
  vi.stubEnv("PADDLE_API_KEY", "fixture");
  vi.stubEnv("PADDLE_WEBHOOK_SECRET", "fixture");
  vi.stubEnv("NEXT_PUBLIC_PADDLE_ENVIRONMENT", "sandbox");
  vi.stubEnv("NEXT_PUBLIC_PADDLE_CLIENT_TOKEN", "test_fixture");
  vi.stubEnv("NEXT_PUBLIC_PADDLE_PRICE_MONTHLY", "pri_" + "m".repeat(26));
  vi.stubEnv("NEXT_PUBLIC_PADDLE_PRICE_YEARLY", "pri_" + "y".repeat(26));
});
afterEach(() => vi.unstubAllEnvs());

it("next.config keeps tunnel origins in development and does not no-store public /premium", async () => {
  const source = read("next.config.ts");
  expect(source).not.toContain("devtunnels.ms0");
  expect(source).toContain('source: "/uvoz-kase"');
  expect(source).toContain('destination: "/uvoz"');

  const [beforeDev] = source.split("if (phase === PHASE_DEVELOPMENT_SERVER)");
  expect(beforeDev).not.toContain("*.devtunnels.ms");
  expect(beforeDev).not.toContain("localhost:3000");

  const config = await nextConfig(PHASE_DEVELOPMENT_SERVER);
  expect(config.experimental?.serverActions).toMatchObject({
    allowedOrigins: [
      "localhost:3000",
      "127.0.0.1:3000",
      "*.euw.devtunnels.ms",
      "*.devtunnels.ms",
    ],
  });

  const redirects = await config.redirects?.();
  expect(redirects).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ source: "/uvoz-kase", destination: "/uvoz", permanent: false }),
    ]),
  );

  const headers = await config.headers?.();
  const noStore = headers?.filter(({ headers: list }) =>
    list.some(({ key, value }) => key === "Cache-Control" && /no-store/i.test(value)),
  );
  expect(noStore?.some(({ source: path }) => path === "/premium" || path === "/premium/:path*")).toBe(
    false,
  );
  expect(noStore?.map(({ source: path }) => path)).toEqual(
    expect.arrayContaining(["/premium/ponuda/:path*", "/premium/upravljanje/:path*"]),
  );

  const noindex = headers?.filter(({ headers: list }) =>
    list.some(({ key, value }) => key === "X-Robots-Tag" && value === "noindex, nofollow"),
  );
  expect(noindex?.map(({ source: path }) => path)).toEqual(
    expect.arrayContaining(["/uvoz/:path*", "/normativi/:path*"]),
  );
});

it("landing FAQ lists 0 / 990 / 1.990 / 3.990 / 5.990 and the yearly rule", () => {
  const html = renderToStaticMarkup(createElement(LandingFaq));
  const answer = sr.marketing.landing.faq.find((item) => item.question === "Koliko košta TreuPlate?")!.answer;
  expect(html).toContain(answer);
  expect(answer).toContain("0");
  expect(answer).toContain("990");
  expect(answer).toContain("1.990");
  expect(answer).toContain("3.990");
  expect(answer).toContain("5.990");
  expect(answer).toContain("10 meseci, a 2 su gratis");
});

it("premium hero, flags, compare breakpoint, and Pro card stay on the approved copy", () => {
  const premiumPage = read("components/billing/PremiumPage.tsx");
  const compare = read("components/billing/PlanCompare.tsx");
  const css = read("app/globals.css");
  const planCard = read("components/marketing/PlanCard.tsx");
  const pricingTiers = read("components/billing/PricingTiers.tsx");

  expect(premiumPage).not.toContain("FaqAccordion");
  expect(premiumPage).not.toContain("sr.premium.faqTitle");
  expect(premiumPage).toContain("prem-hero");
  expect(premiumPage).toContain("sr.premium.heroLead");
  expect(premiumPage).toContain("sr.premium.trustCancel");
  expect(sr.premium.mostPopular).toBe("Najpopularnije");
  expect(pricingTiers).toContain("sr.premium.mostPopular");
  expect(planCard).toContain("Preporučeno");
  expect(planCard).not.toContain("Najpopularnije");

  expect(compare).toContain("max-[860px]:hidden");
  expect(compare).toContain("min-[861px]:hidden");

  expect(css).toMatch(/\.prem-hero\s*\{/);
  expect(css).toMatch(/\.premium-pro-card\s*\{/);
  expect(css).not.toMatch(/\.premium-pro-card\s*\{[^}]*gradient-accent-panel/);
});

it("/ and /premium meta descriptions use the ti form", () => {
  expect(home.description).toMatch(/Računaj |skaliraj |organizuj /);
  expect(home.description).not.toMatch(/Računajte|skalirajte|organizujte|vašoj kuhinji/);
  expect(premium.description).toMatch(/Izaberi |tvojoj/);
  expect(premium.description).not.toMatch(/Izaberite|vašoj kuhinji/);
});

it("Team and Business cards keep the full approved feature lists", () => {
  expect(TIER_DEFINITIONS.find((tier) => tier.key === "team")!.features).toEqual([
    ...sr.billingTiers.team.features,
  ]);
  expect(TIER_DEFINITIONS.find((tier) => tier.key === "business")!.features).toEqual([
    ...sr.billingTiers.business.features,
  ]);
  expect(PLANS.find((plan) => plan.id === "team")!.features).toEqual([...sr.billingTiers.team.features]);
  expect(PLANS.find((plan) => plan.id === "business")!.features).toEqual([
    ...sr.billingTiers.business.features,
  ]);
  expect(featuresForSurface(sr.billingTiers.team.features, "premium")).toEqual([
    ...sr.billingTiers.team.features,
  ]);
  expect(featuresForSurface(sr.billingTiers.business.features, "premium")).toEqual([
    ...sr.billingTiers.business.features,
  ]);
});

it("legacy .xls files tell the cook to save as .xlsx", () => {
  expect(posImportSr.errorXls.toLowerCase()).toContain("sačuvaj");
  expect(posImportSr.errorXls).toContain(".xlsx");
  expect(posImportSr.howToTip3).toContain("sačuvaj kao .xlsx");
});

it("does not stage .env.local", () => {
  expect(read(".gitignore")).toMatch(/^\.env\.local$/m);
});
