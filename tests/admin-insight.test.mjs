import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_SEARCH, paddleDashboardUrl, searchItems, searchQuery } from "../lib/admin/insight-filters.ts";

test("searchQuery normalizes and requires 2+ characters", () => {
  assert.equal(searchQuery("  a  "), null);
  assert.equal(searchQuery(42), null);
  assert.equal(searchQuery("  ana   pera "), "ana pera");
  assert.equal(searchQuery("x".repeat(300))?.length, 100);
});

test("paddleDashboardUrl links only real Paddle ids, sandbox by default", () => {
  assert.equal(paddleDashboardUrl("sandbox", "ctm_01h8abcdefghjk"), "https://sandbox-vendors.paddle.com/customers-v2/ctm_01h8abcdefghjk");
  assert.equal(paddleDashboardUrl("production", "sub_01h8abcdefghjk"), "https://vendors.paddle.com/subscriptions-v2/sub_01h8abcdefghjk");
  assert.equal(paddleDashboardUrl(undefined, "sub_01h8abcdefghjk")?.startsWith("https://sandbox-vendors"), true);
  assert.equal(paddleDashboardUrl("production", null), null);
  assert.equal(paddleDashboardUrl("production", "ctm_../../x"), null);
  assert.equal(paddleDashboardUrl("production", "txn_01h8abcdefghjk"), null);
});

test("searchItems flattens groups in order with the right links", () => {
  assert.deepEqual(searchItems(EMPTY_SEARCH), []);
  const items = searchItems({
    users: [{ id: "u1", name: "Ana", email: "ana@x.rs", status: "active" }],
    venues: [{ id: "v1", name: "Kafana", owner_id: "u2", owner: "Pera" }],
    tickets: [{ id: "t1", subject: "Naplata", status: "waiting_support", email: null, updated_at: "2026-01-01" }],
  });
  assert.deepEqual(
    items.map((i) => [i.group, i.title, i.sub, i.href]),
    [
      ["users", "Ana", "ana@x.rs", "/admin/korisnici?n=u1"],
      ["venues", "Kafana", "Pera", "/admin/korisnici?n=u2"],
      ["tickets", "Naplata", "", "/admin/tiketi?tiket=t1#support-thread"],
    ],
  );
  assert.equal(searchItems({ ...EMPTY_SEARCH, users: [{ id: "u3", name: null, email: "z@x.rs", status: "active" }] })[0].sub, "");
});
