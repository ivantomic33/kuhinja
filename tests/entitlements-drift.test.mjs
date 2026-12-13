import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

function planFeatureKeys() {
  const plans = readFileSync(new URL("../lib/billing/plans.ts", import.meta.url), "utf8");
  const block = plans.match(/features: \{([\s\S]*?)\n    \},/)?.[1] ?? "";
  const keys = [...block.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]);
  assert.ok(keys.length > 10, "parsed PLANS features");
  return keys;
}

/** Body of the newest migration that (re)defines `signature`. */
function latestDefinition(signature) {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(new URL(f, dir), "utf8"))
    .filter((text) => text.includes(`function ${signature}(`))
    .at(-1);
  assert.ok(sql, `no migration defines ${signature}`);
  const from = sql.indexOf(`function ${signature}(`);
  return sql.slice(from, sql.indexOf("$$;", sql.indexOf("$$", from) + 2));
}

/** Rows of tenant_private.feature_plans from the newest seeding migration (Update 2.1, O8). */
function featurePlans() {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(new URL(f, dir), "utf8"))
    .filter((text) => text.includes("insert into tenant_private.feature_plans"))
    .at(-1);
  assert.ok(sql, "no migration seeds tenant_private.feature_plans");
  const from = sql.indexOf("insert into tenant_private.feature_plans");
  const block = sql.slice(from, sql.indexOf(";", from));
  const rows = [...block.matchAll(/\('(\w+)', '(\w+)', (true|false)\)/g)]
    .map(([, feature, minPlan, inEntitlements]) => ({ feature, minPlan, inEntitlements: inEntitlements === "true" }));
  assert.ok(rows.length > 10, "parsed feature_plans seed");
  return rows;
}

// Both SQL gates read tenant_private.feature_plans; manageSubscription stays in code.
test("get_entitlements and workspace_has_feature read feature_plans", () => {
  for (const fn of ["public.get_entitlements", "tenant_private.workspace_has_feature"]) {
    assert.match(latestDefinition(fn), /from tenant_private\.feature_plans f/, `${fn} must read feature_plans`);
    assert.doesNotMatch(latestDefinition(fn), /case p_feature/, `${fn} must not keep its own feature list`);
  }
});

// Every feature in PLANS must be returned by the newest public.get_entitlements,
// otherwise paid/manual plans silently read as Free (reviewAlerts, Dec 2026).
test("get_entitlements returns every PLANS feature", () => {
  const returned = new Set(featurePlans().filter((row) => row.inEntitlements).map((row) => row.feature));
  returned.add("manageSubscription");
  assert.deepEqual(planFeatureKeys().filter((key) => !returned.has(key)), []);
});

// The server-side gate (RLS, RPCs) must know every feature the UI shows (Update 2.1, S10/S15).
test("workspace_has_feature knows every PLANS feature", () => {
  const known = new Set(featurePlans().map((row) => row.feature));
  known.add("manageSubscription");
  assert.deepEqual(planFeatureKeys().filter((key) => !known.has(key)), []);
});

// Legacy plan values are normalized in one SQL function that matches the TS mapping.
test("SQL plan normalization uses one function that matches normalizeBillingPlan", () => {
  const normalize = latestDefinition("tenant_private.normalize_plan");
  for (const [from, to] of [["starter", "pro"], ["team", "business"], ["advanced", "business"]]) {
    assert.match(normalize, new RegExp(`when '${from}' then '${to}'`));
  }
  for (const fn of ["public.get_entitlements", "tenant_private.workspace_has_feature", "tenant_private.workspace_effective_plan", "public.schedule_rank"]) {
    const body = latestDefinition(fn);
    assert.match(body, /tenant_private\.normalize_plan\(/, `${fn} must use normalize_plan`);
    assert.doesNotMatch(body, /'starter'|'team'|'advanced'/, `${fn} must not compare legacy plan names`);
  }
});

// HACCP is gated in SQL too (Update 2.1, S10): PLANS must keep exposing it.
test("PLANS exposes haccp so both SQL gates are checked for it", () => {
  assert.ok(planFeatureKeys().includes("haccp"));
});
