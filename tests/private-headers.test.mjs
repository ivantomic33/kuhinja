import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const loadTs = createRequire(import.meta.url)("./helpers/load-ts.cjs");

// Update 2.1 S12: every signed-in section is noindex + no-store; public pages are not.
test("next.config headers cover every auth section and keep public pages cacheable", async () => {
  const { default: config } = loadTs("next.config.ts", {
    "@serwist/next": () => (value) => value,
    "./lib/paddle/config": { getPaddleConfig: () => ({}) },
    "./lib/config/env": { getSiteUrl: () => "http://localhost:3000" },
    "./lib/security/headers": { getSecurityHeaders: () => [] },
  });
  const headers = await (await config("phase-development-server")).headers();
  const has = (source, key) => headers.some((h) => h.source === source && h.headers.some((x) => x.key === key));
  for (const section of ["haccp", "recenzije", "stolovi", "tutorijal", "dashboard", "settings", "premium/ponuda", "allergens", "notifications"]) {
    assert.ok(has(`/${section}/:path*`, "Cache-Control"), `${section} no-store`);
    assert.ok(has(`/${section}/:path*`, "X-Robots-Tag"), `${section} noindex`);
  }
  for (const source of ["/premium/:path*", "/rezervacije/:path*", "/settings/nalog/:path*"]) {
    assert.ok(!headers.some((h) => h.source === source), `${source} must not get private headers`);
  }
});
