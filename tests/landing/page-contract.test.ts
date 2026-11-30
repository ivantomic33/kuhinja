import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MarketingPage from "@/app/(marketing)/page";
import { PLANS } from "@/components/marketing/PlanCard";

const root = process.cwd();

function read(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}

describe("landing page contract", () => {
  const page = read("app/(marketing)/page.tsx");
  const hero = read("components/marketing/LandingHero.tsx");
  const pricing = read("components/marketing/LandingPricing.tsx");
  const pilot = read("components/marketing/LandingPilot.tsx");
  const header = read("components/marketing/MarketingHeader.tsx");
  const finalCta = read("components/marketing/LandingFinalCta.tsx");
  const mobile = read("components/marketing/MobileCta.tsx");
  const html = renderToStaticMarkup(MarketingPage());

  it("has exactly one h1 in the hero", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<h1 id="hero-title"[^>]*>.*trošak porcije/);
  });

  it("presents the six landing sections in order", () => {
    expect([...html.matchAll(/<section\b[^>]*aria-labelledby="([^"]+)"/g)].map(([, id]) => id)).toEqual([
      "hero-title", "modules-title", "benefits-title", "pricing-title", "faq-heading", "closing-title",
    ]);
    for (const label of ["Recepti i cena porcije", "Magacin i trebovanje", "Nabavka", "Smene i ček-liste",
      "Za vlasnike i menadžere restorana", "Za šefove kuhinje i tim"]) {
      expect(html).toMatch(new RegExp(`<h3[^>]*>${label}</h3>`));
    }
  });

  it("all Započni besplatno entry points go to /register", () => {
    expect(hero).toContain('href="/register"');
    expect(finalCta).toContain('href="/register"');
    expect(mobile).toContain('href="/register"');
    expect(header).toContain('href="/register"');
  });

  it("/login remains available from the header", () => {
    expect(header).toContain('href="/login"');
  });

  it("#paketi has 5 plans in order Free, Starter, Pro, Team, Business", () => {
    expect(pricing).toContain('id="paketi"');
    expect(PLANS.map((plan) => plan.id)).toEqual([
      "free",
      "starter",
      "pro",
      "team",
      "business",
    ]);
  });

  it("Preporučeno appears once on Pro", () => {
    expect(PLANS.filter((plan) => plan.popular)).toHaveLength(1);
    expect(PLANS.find((plan) => plan.popular)?.id).toBe("pro");
  });

  it("pilot has no blockquote", () => {
    expect(pilot.toLowerCase()).not.toContain("blockquote");
  });

  it("header has Paketi", () => {
    expect(header).toContain("Paketi");
  });

  it("does not claim Najpopularnije on /", () => {
    expect(page).not.toContain("Najpopularnije");
    expect(pricing).not.toContain("Najpopularnije");
    expect(hero).not.toContain("Najpopularnije");
  });

  it("keeps landing and checkout anchors and links to the public guide", () => {
    for (const id of ["funkcije", "paketi", "cenovnik"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(header).toContain("#funkcije");
    expect(header).toContain('href="/kako-poceti"');
    expect(header).toContain("/premium");
    expect(header).toContain('href="/faq"');
    expect(header).toContain("Kako početi");
    expect(header).not.toContain("#features");
    expect(hero).toContain('href="#paketi"');
    expect(hero).toContain("copy.plansCta");
    expect(finalCta).toContain('href="/kako-poceti"');
    expect(mobile).toContain('href="#paketi"');
    expect(mobile).toContain("Paketi");
    expect(mobile).toContain("flex-1");
    expect(mobile).toContain("secondaryCtaClass");
  });
});
