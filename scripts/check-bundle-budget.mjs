// Fails the build when a route's first-load JS (gzip) exceeds its budget.
// Reads the manifests `next build` writes, so it needs a finished `.next/` build.
// Sizes are KiB of gzip, matching docs/perf/README.md (next build prints kB = 1000 B).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DEFAULT_KIB = 300; // largest app route (recipes) is 298.9 KiB incl. layouts after P-08; must not grow
const BUDGETS_KIB = {
  "/(marketing)/page": 155, // landing is 149.1 KiB incl. layouts + Speed Insights (P-08: lazy motion features)
  "/(app)/settings/nalog/page": 340, // 339.1 KiB: MFA settings still load supabase-js up front
};

const dir = process.argv[2] ?? ".next";
const readJson = (file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const { pages } = readJson("app-build-manifest.json");
const { rootMainFiles } = readJson("build-manifest.json");

const gzipCache = new Map();
const gzipBytes = (file) => {
  if (!gzipCache.has(file)) gzipCache.set(file, gzipSync(readFileSync(join(dir, file))).length);
  return gzipCache.get(file);
};

const rows = Object.entries(pages)
  .filter(([route]) => route.endsWith("/page"))
  .map(([route, files]) => {
    // Page entries omit their layouts' chunks: add every ancestor layout ("/layout", "/(app)/layout", …).
    const segments = route.split("/").slice(1, -1);
    const layouts = segments.map((_, i) => `/${segments.slice(0, i).concat("layout").join("/")}`);
    layouts.unshift("/layout");
    const layoutFiles = [...new Set(layouts)].flatMap((key) => pages[key] ?? []);
    const js = new Set([...rootMainFiles, ...layoutFiles, ...files].filter((f) => f.endsWith(".js")));
    const kib = [...js].reduce((sum, f) => sum + gzipBytes(f), 0) / 1024;
    return { route, kib, budget: BUDGETS_KIB[route] ?? DEFAULT_KIB };
  })
  .sort((a, b) => b.kib - a.kib);

const over = rows.filter((r) => r.kib > r.budget);
for (const r of new Set([...over, ...rows.slice(0, 5), ...rows.filter((r) => r.route in BUDGETS_KIB)])) {
  console.log(`${r.kib > r.budget ? "OVER" : "ok  "} ${r.kib.toFixed(1).padStart(6)} / ${r.budget} KiB  ${r.route}`);
}
if (over.length) {
  console.error(`\n${over.length} route(s) over the first-load JS budget (see docs/perf/README.md).`);
  process.exit(1);
}
