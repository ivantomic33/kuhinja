import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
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
  const steps = read("components/marketing/LandingSteps.tsx");
  const modules = read("components/marketing/LandingModules.tsx");

  it("has exactly one h1 in the hero", () => {
    expect(hero.match(/<h1[\s>]/g)?.length ?? 0).toBe(1);
    expect(page.includes("<LandingHero")).toBe(true);
    expect(hero).toContain("copy.heroTitle");
    expect(hero).not.toContain("Znaj tačno ");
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

  it("in-page anchors use #funkcije and #kako-poceti", () => {
    expect(steps).toContain('id="kako-poceti"');
    expect(modules).toContain('id="funkcije"');
    expect(modules).not.toContain('id="features"');
    expect(header).toContain("#funkcije");
    expect(header).toContain("#kako-poceti");
    expect(header).toContain("Kako početi");
    expect(header).not.toContain("#features");
    expect(hero).toContain('href="#paketi"');
    expect(hero).toContain("copy.plansCta");
    expect(finalCta).toContain('href="#kako-poceti"');
    expect(mobile).toContain('href="#paketi"');
    expect(mobile).toContain("Paketi");
    expect(mobile).toContain("flex-1");
    expect(mobile).toContain("secondaryCtaClass");
  });
});
