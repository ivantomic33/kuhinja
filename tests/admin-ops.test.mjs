import assert from "node:assert/strict";
import test from "node:test";
import { deviceLabel, gdprFileName, pickUserIds, toggleTag } from "../lib/admin/ops-filters.ts";
import { healthLevel } from "../lib/admin/overview-filters.ts";
import { adminNavFor, canOpenAdminPage } from "../lib/admin/roles.ts";

const A = "11111111-2222-4333-8444-555555555555";
const B = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

test("pickUserIds keeps unique lowercased UUIDs up to the cap", () => {
  assert.deepEqual(pickUserIds([A, A.toUpperCase(), "nope", 5, B]), [A, B]);
  assert.deepEqual(pickUserIds([A, B], 1), [A]);
});

test("toggleTag adds, removes and drops unknown tags", () => {
  assert.deepEqual(toggleTag([], "greska"), ["greska"]);
  assert.deepEqual(toggleTag(["pitanje", "x"], "naplata"), ["naplata", "pitanje"]);
  assert.deepEqual(toggleTag(["naplata"], "naplata"), []);
});

test("deviceLabel and gdprFileName", () => {
  assert.equal(deviceLabel(null), "Nepoznat uređaj");
  assert.equal(
    deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0"),
    "Edge · Windows",
  );
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17.0 Mobile Safari/604.1"), "Safari · iOS");
  assert.equal(gdprFileName(A, new Date("2026-12-02T10:00:00Z")), "gdpr-11111111-2026-12-02.json");
});

test("healthLevel grades by age and problems", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  assert.equal(healthLevel({ lastAt: null, now, warnHours: 1, badHours: 2 }), "unknown");
  assert.equal(healthLevel({ lastAt: "2026-12-02T11:30:00Z", now, warnHours: 1, badHours: 2 }), "ok");
  assert.equal(healthLevel({ lastAt: "2026-12-02T11:30:00Z", now, warnHours: 1, badHours: 2, problems: 1 }), "warn");
  assert.equal(healthLevel({ lastAt: "2026-12-02T10:30:00Z", now, warnHours: 1, badHours: 2 }), "warn");
  assert.equal(healthLevel({ lastAt: "2026-12-02T09:00:00Z", now, warnHours: 1, badHours: 2 }), "bad");
});

test("system health page is open to every admin role", () => {
  for (const role of ["owner", "support", "reader"]) {
    assert.equal(canOpenAdminPage(role, "sistem"), true);
    assert.ok(adminNavFor(role).some((item) => item.key === "sistem"));
  }
  assert.equal(canOpenAdminPage(null, "sistem"), false);
});
