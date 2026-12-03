import assert from "node:assert/strict";
import test from "node:test";
import { describeAlert, toNotifications } from "../lib/alerts/notifications.ts";

const R = "11111111-2222-4333-8444-555555555555";

const alert = (over) => ({
  id: "a1",
  kind: "recipe_cost_change",
  subject_id: R,
  payload: {},
  created_at: "2026-12-01T10:00:00Z",
  read_at: null,
  ...over,
});

test("recipe_cost_change shows old and new cost with a signed change", () => {
  const item = describeAlert(alert({
    payload: { recipe_name: "Gulaš", old_cost: "100", new_cost: 112.5, change_percent: 12.5 },
  }));
  assert.equal(item.title, "Promena troška recepta");
  assert.match(item.message, /^Gulaš: trošak je promenjen sa 100,00 na 112,50 RSD po porciji \(\+12,5%\)\.$/);
  assert.equal(item.href, `/recipes/${R}`);
  assert.equal(item.unread, true);
});

test("a price drop gets a minus sign and missing numbers are skipped", () => {
  assert.match(describeAlert(alert({ payload: { recipe_name: "Supa", change_percent: -8 } })).message, /^Supa: trošak je promenjen \(−8,0%\)\.$/);
  assert.equal(describeAlert(alert({ payload: null })).message, "Recept: trošak je promenjen.");
});

test("food cost and low stock alerts are described", () => {
  const over = describeAlert(alert({
    kind: "food_cost_over_target",
    payload: { recipe_name: "Pica", food_cost_pct: 34.25, target_food_cost_pct: 30 },
  }));
  assert.equal(over.message, "Pica: food cost je 34,3% (cilj 30,0%).");
  const low = describeAlert(alert({
    kind: "low_stock",
    read_at: "2026-12-02T10:00:00Z",
    payload: { ingredient_name: "Brašno", current_stock: 2, par_level: 10, unit: "kg" },
  }));
  assert.equal(low.message, "Brašno: na stanju 2 kg (minimum 10 kg).");
  assert.equal(low.href, "/skladiste");
  assert.equal(low.unread, false);
});

test("unknown kinds fall back to a generic row", () => {
  const item = describeAlert(alert({ kind: "future_kind" }));
  assert.equal(item.title, "Obaveštenje");
  assert.equal(item.href, null);
});

test("toNotifications puts unread first, then newest", () => {
  const items = toNotifications([
    alert({ id: "old-unread", created_at: "2026-11-01T00:00:00Z" }),
    alert({ id: "new-read", created_at: "2026-12-03T00:00:00Z", read_at: "2026-12-03T01:00:00Z" }),
    alert({ id: "new-unread", created_at: "2026-12-02T00:00:00Z" }),
  ]);
  assert.deepEqual(items.map((i) => i.id), ["new-unread", "old-unread", "new-read"]);
});
