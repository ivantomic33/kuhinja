import assert from "node:assert/strict";
import test from "node:test";
import { AUDIT_ACTION_PREFIX, auditQueryString, parseAuditQuery } from "../lib/admin/audit-filters.ts";
import { overviewDays } from "../lib/admin/overview-filters.ts";

test("overview accepts only the supported single-value periods", () => {
  assert.equal(overviewDays("7"), 7);
  assert.equal(overviewDays("14"), 14);
  assert.equal(overviewDays("30"), 30);
  assert.equal(overviewDays(undefined), 30);
  assert.equal(overviewDays("07"), 30);
  assert.equal(overviewDays(["7", "14"]), 30);
});

test("ticket audit filter carries the support action prefix into CSV links", () => {
  const query = parseAuditQuery({ action: "support", days: "7" });
  assert.equal(query.group, "support");
  assert.equal(AUDIT_ACTION_PREFIX[query.group], "support.");
  assert.equal(auditQueryString(query), "?action=support&days=7");
});

test("audit filters ignore duplicate parameters and unknown action groups", () => {
  assert.deepEqual(parseAuditQuery({ q: ["a", "b"], days: ["7", "90"], page: ["2", "3"], action: "constructor" }), {
    q: "", actor: null, group: null, days: 30, page: 1,
  });
  assert.equal(parseAuditQuery({ action: "manual", days: "7", page: "2" }).group, "manual");
  assert.deepEqual(
    parseAuditQuery(new URLSearchParams("q=a&q=b&action=manual&days=7&days=90")),
    parseAuditQuery({ q: ["a", "b"], action: "manual", days: ["7", "90"] }),
  );
});
