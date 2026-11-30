import { afterEach, beforeEach, expect, it, vi } from "vitest";
import robots from "@/app/robots";

const origin = "https://treuplate.example";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin));
afterEach(() => vi.unstubAllEnvs());

it("disallows app, account flow, and token paths while leaving public pricing crawlable", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
  const disallow = rules?.disallow;
  const blocked = Array.isArray(disallow) ? disallow : disallow ? [disallow] : [];

  expect(blocked).toEqual(expect.arrayContaining([
    "/dashboard", "/recipes", "/ingredients", "/trebovanje", "/purchase-orders",
    "/raspored", "/shift", "/scaler", "/settings", "/podesavanja", "/otpad",
    "/uvoz", "/normativi", "/api/", "/auth/", "/login", "/register",
    "/forgot-password", "/reset-password", "/premium/", "/invite/", "/r/",
    "/checkout", "/welcome", "/~offline",
  ]));
  expect(blocked.some((rule) => "/premium".startsWith(rule))).toBe(false);
});

it("allows the site root", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
  expect(rules?.allow).toBe("/");
});

it("points the sitemap entry at sitemap.xml under the site origin", () => {
  const result = robots();
  expect(result.sitemap).toBe(`${origin}/sitemap.xml`);
  expect(result.host).toBe(origin);
});
