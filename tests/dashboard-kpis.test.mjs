import assert from "node:assert/strict";
import test from "node:test";
import { changePct, salesKpis } from "../lib/dashboard/kpis.ts";

const sale = (saleDate, recipeId, portions, price) => ({ saleDate, recipeId, portions, price });
const costs = new Map([["a", 100]]);

test("salesKpis: ends today when today has sales, splits this week vs the week before", () => {
  const kpis = salesKpis({
    today: "2026-12-13",
    portionCosts: costs,
    sales: [
      sale("2026-12-13", "a", 2, 400), // this week: revenue 800, cost 200
      sale("2026-12-05", "a", 1, 400), // previous week: revenue 400, cost 100
      sale("2026-11-20", "a", 9, 400), // outside the 14 days
    ],
  });
  assert.equal(kpis.end, "2026-12-13");
  assert.equal(kpis.revenue.values.length, 14);
  assert.equal(kpis.revenue.current, 800);
  assert.equal(kpis.revenue.previous, 400);
  assert.equal(kpis.cost.current, 200);
  assert.equal(kpis.margin.current, 600);
  assert.equal(kpis.pct.current, 25);
  assert.equal(kpis.pct.previous, 25);
  assert.equal(kpis.coverage, 1);
});

test("salesKpis: falls back to yesterday; uncosted sales count as revenue but not margin or %", () => {
  const kpis = salesKpis({
    today: "2026-12-13",
    portionCosts: costs,
    sales: [sale("2026-12-12", "a", 1, 400), sale("2026-12-12", "b", 1, 600)],
  });
  assert.equal(kpis.end, "2026-12-12");
  assert.equal(kpis.revenue.current, 1000);
  assert.equal(kpis.margin.current, 300);
  assert.equal(kpis.pct.current, 25);
  assert.equal(kpis.coverage, 0.4);
  assert.equal(kpis.pct.previous, null);
});

test("salesKpis: no sales → no data, never zero-filled percentages", () => {
  const kpis = salesKpis({ today: "2026-12-13", portionCosts: costs, sales: [] });
  assert.equal(kpis.hasSales, false);
  assert.equal(kpis.pct.current, null);
  assert.equal(kpis.coverage, null);
});

test("changePct", () => {
  assert.equal(changePct(150, 100), 50);
  assert.equal(changePct(50, 0), null);
});
