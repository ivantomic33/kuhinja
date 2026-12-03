import assert from "node:assert/strict";
import test from "node:test";
import { buildVariance, classifyVariance, varianceLevel } from "../lib/stock/variance.ts";

const meta = { ingredientId: "i1", name: "Pršut", unit: "kg" };
const iv = (expected, gap, unitCost = 3000, countedAt = "2026-12-01T10:00:00+00:00") =>
  ({ countedAt, expected, gap, unitCost });

test("varianceLevel: small or cheap deviations stay ok", () => {
  assert.equal(varianceLevel(iv(10, 0.3)), "ok"); // 3%
  assert.equal(varianceLevel(iv(10, 2, 20)), "ok"); // 20% but 40 din (so, začini)
});

test("varianceLevel: warn and crit thresholds", () => {
  assert.equal(varianceLevel(iv(10, 0.6, 1000)), "warn"); // 6%, 600 din
  assert.equal(varianceLevel(iv(10, 1.8)), "crit"); // 18%
  assert.equal(varianceLevel(iv(100, 1.2, 3000)), "crit"); // 1.2% but 3 600 din
});

test("varianceLevel: surplus is capped at warn, no sales judged by value only", () => {
  assert.equal(varianceLevel(iv(10, -3)), "warn");
  assert.equal(varianceLevel(iv(0, 0.5, 1000)), "warn");
  assert.equal(varianceLevel(iv(0, 0.1, 1000)), "ok");
});

test("classifyVariance: one-off shortage suggests loss", () => {
  const r = classifyVariance(meta, [iv(8.2, 1.8), iv(8, 0.1)]);
  assert.equal(r.level, "crit");
  assert.equal(r.cause, "loss");
  assert.equal(r.repeats, 1);
  assert.ok(Math.abs(r.pct - 21.95) < 0.01);
  assert.equal(r.value, 5400);
});

test("classifyVariance: repeated shortage suggests portion size", () => {
  const r = classifyVariance(meta, [iv(12.5, 0.9, 900), iv(12, 0.8, 900), iv(11, 0.9, 900)]);
  assert.equal(r.cause, "portion");
  assert.equal(r.repeats, 3);
});

test("classifyVariance: surplus and flip-flop", () => {
  assert.equal(classifyVariance(meta, [iv(6.5, -0.6, 1000)]).cause, "surplus");
  assert.equal(classifyVariance(meta, [iv(10, -1), iv(10, 1)]).cause, "count");
  assert.equal(classifyVariance(meta, [iv(10, 1), iv(10, -1)]).cause, "count");
  assert.equal(classifyVariance(meta, [iv(10, 0.1)]).cause, "ok");
});

test("buildVariance groups per ingredient, newest first, worst first", () => {
  const rows = [
    { ingredient_id: "a", ingredient_name: "Brašno", unit: "kg", counted_at: "2026-12-01T10:00:00+00:00", expected: "25", gap: "0.3", unit_cost: "80" },
    { ingredient_id: "b", ingredient_name: "Pršut", unit: "kg", counted_at: "2026-11-24T10:00:00+00:00", expected: "8", gap: "0.1", unit_cost: "3000" },
    { ingredient_id: "b", ingredient_name: "Pršut", unit: "kg", counted_at: "2026-12-01T10:00:00+00:00", expected: "8.2", gap: "1.8", unit_cost: "3000" },
  ];
  const out = buildVariance(rows);
  assert.deepEqual(out.map((r) => [r.name, r.level, r.cause]), [["Pršut", "crit", "loss"], ["Brašno", "ok", "ok"]]);
  assert.equal(out[0].countedAt, "2026-12-01T10:00:00+00:00");
});

test("briefWarnings surfaces the worst flagged odstupanje", async () => {
  const { briefWarnings } = await import("../lib/dashboard/brief.ts");
  const worst = classifyVariance(meta, [iv(8.2, 1.8)]);
  const base = { sales: null, dishes: [], target: { min: 28, max: 32 }, wasteAmount: null, priceChanges: null, gap: null, draftOrders: null };
  assert.deepEqual(briefWarnings({ ...base, variance: [worst] }), [{ kind: "consumption", severity: "crit", count: 1, worst }]);
  assert.deepEqual(briefWarnings({ ...base, variance: [] }), []);
});
