import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// Every feature in PLANS must be returned by the newest public.get_entitlements,
// otherwise paid/manual plans silently read as Free (reviewAlerts, Dec 2026).
test("get_entitlements returns every PLANS feature", () => {
  const plans = readFileSync(new URL("../lib/billing/plans.ts", import.meta.url), "utf8");
  const block = plans.match(/features: \{([\s\S]*?)\n    \},/)?.[1] ?? "";
  const keys = [...block.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]);
  assert.ok(keys.length > 10, "parsed PLANS features");

  const dir = new URL("../supabase/migrations/", import.meta.url);
  const latest = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(new URL(f, dir), "utf8"))
    .filter((sql) => sql.includes("function public.get_entitlements"))
    .at(-1);
  const missing = keys.filter((key) => !latest.includes(`'${key}'`));
  assert.deepEqual(missing, []);
});
