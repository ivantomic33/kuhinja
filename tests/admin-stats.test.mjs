import assert from "node:assert/strict";
import test from "node:test";
import { canOpenAdminPage, adminNavFor } from "../lib/admin/roles.ts";
import { churnRate, formatShare, ratio, statsDays } from "../lib/admin/stats-filters.ts";

test("stats period accepts only the supported single values", () => {
  assert.equal(statsDays("7"), 7);
  assert.equal(statsDays("90"), 90);
  assert.equal(statsDays("365"), 365);
  assert.equal(statsDays(undefined), 30);
  assert.equal(statsDays("14"), 30);
  assert.equal(statsDays(["7", "90"]), 30);
});

test("ratio and churn never divide by zero", () => {
  assert.equal(ratio(5, 0), null);
  assert.equal(ratio(1, 4), 0.25);
  assert.equal(ratio(-1, 4), 0);
  assert.equal(churnRate(3, 0), null);
  assert.equal(churnRate(2, 10), 0.2);
  assert.equal(formatShare(null), "—");
  assert.match(formatShare(0.25), /25/);
});

test("Statistika is visible to every admin role", () => {
  for (const role of ["reader", "support", "owner"]) {
    assert.equal(canOpenAdminPage(role, "statistika"), true);
    assert.ok(adminNavFor(role).some((item) => item.key === "statistika"));
  }
  assert.equal(canOpenAdminPage(null, "statistika"), false);
});
