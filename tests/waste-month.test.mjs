import assert from "node:assert/strict";
import test from "node:test";
import { belgradeMonthBounds, parseWasteMonth, wasteMonthBounds } from "../lib/waste/period.ts";

test("parseWasteMonth accepts YYYY-MM only", () => {
  assert.equal(parseWasteMonth("2026-11"), "2026-11");
  assert.equal(parseWasteMonth(["2026-02", "2026-03"]), "2026-02");
  for (const bad of ["2026-13", "2026-00", "2026-1", "1999-12", "2026-11-01", "", undefined, 202611]) {
    assert.equal(parseWasteMonth(bad), null, String(bad));
  }
});

test("wasteMonthBounds covers the whole month", () => {
  assert.deepEqual(wasteMonthBounds("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(wasteMonthBounds("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  assert.deepEqual(wasteMonthBounds("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
});

test("no month falls back to the current Belgrade month", () => {
  assert.deepEqual(wasteMonthBounds(null), belgradeMonthBounds());
});
