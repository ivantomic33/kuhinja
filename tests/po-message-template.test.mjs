import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PO_TEMPLATE, formatPurchaseOrderText } from "../lib/purchase-orders/text.ts";

const input = {
  workspaceName: "Bistro Lipa",
  orderNumber: 7,
  status: "nacrt",
  supplierName: "Mesara Jović",
  createdAt: "2026-12-01T10:00:00+00:00",
  lines: [
    { name: "Kulen", qty: 5, unit: "kg" },
    { name: "Pavlaka", qty: 2.5, unit: "l" },
  ],
};

test("custom template fills every placeholder", () => {
  const text = formatPurchaseOrderText(input, "Za {dobavljac} #{broj} od {lokal}:\n{stavke}");
  assert.equal(text, "Za Mesara Jović #7 od Bistro Lipa:\n1. Kulen — 5 kg\n2. Pavlaka — 2.5 l");
});

test("empty template falls back to the default", () => {
  assert.equal(formatPurchaseOrderText(input, "  "), formatPurchaseOrderText(input, DEFAULT_PO_TEMPLATE));
  assert.match(formatPurchaseOrderText(input, null), /^Pozdrav Mesara Jović,/);
});

test("unknown braces are left alone and empty orders say so", () => {
  assert.equal(formatPurchaseOrderText({ ...input, lines: [] }, "{x} {stavke}"), "{x} (nema stavki)");
});
