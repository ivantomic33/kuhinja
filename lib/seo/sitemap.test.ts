import { afterEach, beforeEach, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";

const origin = "https://treuplate.example";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin));
afterEach(() => vi.unstubAllEnvs());

it("lists public marketing, FAQ, and legal pages as absolute site URLs", () => {
  expect(sitemap().map(({ url }) => url).sort()).toEqual([
    "/", "/premium", "/kako-poceti", "/faq", "/pravila-koriscenja", "/privatnost", "/povracaj-novca",
  ].map((path) => origin + path).sort());
});

it("gives every sitemap entry a Date lastModified", () => {
  const entries = sitemap();
  expect(entries.length).toBeGreaterThan(0);
  for (const entry of entries) {
    expect(entry.lastModified).toBeInstanceOf(Date);
  }
});
