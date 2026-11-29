import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadTiers, tryLoadTiers } from "@/lib/billing/tiers";

const plans = ["STARTER", "PRO", "TEAM", "BUSINESS"] as const;
const id = (letter: string) => `pri_${letter.repeat(26)}`;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_PADDLE_PRICE_MONTHLY", "");
  vi.stubEnv("NEXT_PUBLIC_PADDLE_PRICE_YEARLY", "");
  vi.stubEnv("PADDLE_PRICE_ADVANCED_MONTHLY_ID", "");
  vi.stubEnv("PADDLE_PRICE_ADVANCED_YEARLY_ID", "");
  plans.forEach((plan, index) => {
    vi.stubEnv(`PADDLE_PRICE_${plan}_MONTHLY_ID`, id(String(index + 1)));
    vi.stubEnv(`PADDLE_PRICE_${plan}_YEARLY_ID`, id(String(index + 5)));
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("loadTiers", () => {
  it("builds four paid tiers with monthly and yearly Paddle prices", () => {
    const tiers = loadTiers();
    expect(tiers.map((tier) => tier.name)).toEqual(["Starter", "Pro", "Team", "Business"]);
    expect(tiers[1].featured).toBe(true);
    expect(tiers[0].priceId).toEqual({ month: id("1"), year: id("5") });
    expect(tiers[3].priceId).toEqual({ month: id("4"), year: id("8") });
  });

  it("uses legacy aliases as a Business fallback and prefers new IDs", () => {
    vi.stubEnv("PADDLE_PRICE_ADVANCED_MONTHLY_ID", id("a"));
    vi.stubEnv("PADDLE_PRICE_ADVANCED_YEARLY_ID", id("b"));
    expect(loadTiers()[3].priceId.month).toBe(id("4"));
    vi.stubEnv("PADDLE_PRICE_BUSINESS_MONTHLY_ID", "");
    vi.stubEnv("PADDLE_PRICE_BUSINESS_YEARLY_ID", "");
    expect(loadTiers()[3]).toMatchObject({ key: "business", priceId: { month: id("a"), year: id("b") } });
  });

  it("soft-loads missing prices without throwing", () => {
    vi.stubEnv("PADDLE_PRICE_TEAM_YEARLY_ID", "");
    expect(() => loadTiers()).toThrow(/PADDLE_PRICE_TEAM_YEARLY_ID/);
    expect(() => tryLoadTiers()).not.toThrow();
    expect(tryLoadTiers()).toMatchObject({ error: expect.stringContaining("PADDLE_PRICE_TEAM_YEARLY_ID") });
  });

  it("rejects malformed prices without silently using a legacy fallback", () => {
    vi.stubEnv("PADDLE_PRICE_BUSINESS_MONTHLY_ID", "not-a-price-id");
    vi.stubEnv("PADDLE_PRICE_ADVANCED_MONTHLY_ID", id("a"));
    expect(() => loadTiers()).toThrow(/Invalid PADDLE_PRICE_BUSINESS_MONTHLY_ID/);
    expect(tryLoadTiers()).toHaveProperty("error");
  });
});
