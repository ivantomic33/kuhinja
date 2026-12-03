import assert from "node:assert/strict";
import test from "node:test";
import {
  briefAddDays,
  briefSales,
  briefStock,
  briefWarnings,
  buildDailyBrief,
  dishesForDay,
} from "../lib/dashboard/brief.ts";

const TARGET = { min: 28, max: 32 };
const sale = (recipeId, saleDate, portions, price) => ({ recipeId, saleDate, portions, price, createdAt: `${saleDate}T20:00:00Z` });
const costs = new Map([["burger", 300], ["pasta", 150], ["steak", 900]]);
const names = new Map([["burger", "Burger"], ["pasta", "Pasta"], ["steak", "Biftek"], ["soup", "Supa"]]);

test("briefAddDays crosses month and year boundaries", () => {
  assert.equal(briefAddDays("2026-12-01", -1), "2026-11-30");
  assert.equal(briefAddDays("2027-01-01", -1), "2026-12-31");
  assert.equal(briefAddDays("2026-12-03", -8), "2026-11-25");
});

test("briefSales returns null when yesterday has no sales", () => {
  assert.equal(briefSales([sale("burger", "2026-12-01", 3, 1000)], costs, "2026-12-02"), null);
});

test("briefSales totals revenue, costs only costed dishes and compares to the same weekday", () => {
  const sales = [
    sale("burger", "2026-12-02", 10, 1000), // 10 000 rev, 3 000 cost
    sale("soup", "2026-12-02", 5, 400), // 2 000 rev, no cost → excluded from pct
    sale("burger", "2026-11-25", 8, 1000), // last week: 8 000
  ];
  const out = briefSales(sales, costs, "2026-12-02");
  assert.equal(out.revenue, 12_000);
  assert.equal(out.portions, 15);
  assert.equal(out.cost, 3_000);
  assert.equal(out.pct, 30);
  assert.equal(out.compareRevenue, 8_000);
  assert.equal(out.deltaPct, 50);
});

test("briefSales has no delta without last week's sales", () => {
  const out = briefSales([sale("burger", "2026-12-02", 1, 1000)], costs, "2026-12-02");
  assert.equal(out.deltaPct, null);
});

test("dishesForDay ranks by revenue and flags over-target dishes", () => {
  const sales = [
    sale("pasta", "2026-12-02", 20, 600), // 12 000, 25%
    sale("steak", "2026-12-02", 5, 2000), // 10 000, 45% → over
    sale("burger", "2026-12-02", 4, 1000),
    sale("burger", "2026-12-02", 6, 1000), // merged → 10 000, 30%
    sale("soup", "2026-12-02", 2, 300), // no cost
    sale("pasta", "2026-12-01", 99, 600), // other day ignored
  ];
  const dishes = dishesForDay(sales, costs, names, "2026-12-02", TARGET);
  assert.deepEqual(dishes.map((dish) => dish.recipeId), ["pasta", "burger", "steak", "soup"]);
  assert.equal(dishes[0].portions, 20);
  assert.equal(dishes[1].portions, 10);
  assert.equal(dishes[2].over, true);
  assert.equal(dishes[2].pct, 45);
  assert.equal(dishes[3].pct, null);
  assert.equal(dishes[3].over, false);
});

test("briefStock keeps every crit row and at most three warn rows", () => {
  const row = (name, status) => ({ name, qty: "1 kg", min: "5 kg", status, gone: false, remainingShifts: null, level: 20 });
  const rows = [row("a", "crit"), row("b", "crit"), ...["c", "d", "e", "f", "g"].map((name) => row(name, "warn"))];
  const out = briefStock(rows);
  assert.deepEqual(out.rows.map((r) => r.name), ["a", "b", "c", "d", "e"]);
  assert.equal(out.more, 2);
});

test("briefWarnings orders by severity and skips empty signals", () => {
  const warnings = briefWarnings({
    sales: { revenue: 10_000, portions: 10, cost: 3_500, pct: 35, compareRevenue: 20_000, deltaPct: -50 },
    dishes: [
      { recipeId: "x", name: "X", portions: 1, revenue: 100, pct: 40, over: true },
      { recipeId: "y", name: "Y", portions: 1, revenue: 100, pct: 50, over: true },
      { recipeId: "z", name: "Z", portions: 1, revenue: 100, pct: null, over: false },
    ],
    target: TARGET,
    wasteAmount: 500,
    priceChanges: [{ ingredientId: "i", name: "Ulje", unit: "l", before: 100, now: 90, changePct: -10, date: "" },
      { ingredientId: "j", name: "Brašno", unit: "kg", before: 100, now: 120, changePct: 20, date: "" }],
    gap: null,
    draftOrders: 0,
  });
  assert.deepEqual(warnings.map((w) => w.kind), [
    "dayOverTarget", "dishesOverTarget", "revenueDrop", "waste", "priceUp", "missingCost",
  ]);
  const dishes = warnings.find((w) => w.kind === "dishesOverTarget");
  assert.equal(dishes.count, 2);
  assert.equal(dishes.worst, "Y");
  assert.equal(warnings.find((w) => w.kind === "waste").severity, "warn"); // 5% of revenue
  assert.equal(warnings.find((w) => w.kind === "priceUp").change.name, "Brašno");
});

test("briefWarnings is empty on a calm day", () => {
  assert.deepEqual(briefWarnings({
    sales: { revenue: 10_000, portions: 10, cost: 3_000, pct: 30, compareRevenue: 9_000, deltaPct: 11 },
    dishes: [],
    target: TARGET,
    wasteAmount: 0,
    priceChanges: null,
    gap: null,
    draftOrders: null,
  }), []);
});

test("buildDailyBrief covers the Belgrade day before today and caps top dishes", () => {
  const sales = ["burger", "pasta", "steak", "soup", "a", "b"].map((id, index) => sale(id, "2026-12-02", 1, 100 * (index + 1)));
  sales.push(sale("burger", "2026-12-03", 50, 1000)); // today: not in the brief
  const brief = buildDailyBrief({
    today: "2026-12-03",
    sales,
    portionCosts: costs,
    recipeNames: names,
    target: TARGET,
    stockRows: null,
    wasteAmount: null,
    priceChanges: null,
    gap: { title: "Rupa u petak", text: "Nema nikoga u N smeni" },
    draftOrders: 2,
  });
  assert.equal(brief.day, "2026-12-02");
  assert.equal(brief.compareDay, "2026-11-25");
  assert.equal(brief.sales.portions, 6);
  assert.equal(brief.top.length, 5);
  assert.equal(brief.top[0].recipeId, "b");
  assert.equal(brief.stock, null);
  assert.ok(brief.warnings.some((w) => w.kind === "gap"));
  assert.ok(brief.warnings.some((w) => w.kind === "draftOrders" && w.count === 2));
});
