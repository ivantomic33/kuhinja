import assert from "node:assert/strict";
import test from "node:test";
import { rankSupplierQuotes, supplierPriceSchema } from "../lib/suppliers/schemas.ts";

const input = {
  workspaceId: "11111111-1111-4111-8111-111111111111",
  ingredientId: "22222222-2222-4222-8222-222222222222",
  supplierId: "33333333-3333-4333-8333-333333333333",
  price: 120.25,
  validFrom: "2026-11-27",
};

test("supplierPriceSchema accepts a valid quote", () => {
  assert.equal(supplierPriceSchema.safeParse(input).success, true);
});

test("supplierPriceSchema rejects bad dates, precision, zero prices and extra keys", () => {
  assert.equal(supplierPriceSchema.safeParse({ ...input, validFrom: "2026-02-31" }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, validFrom: "27.11.2026" }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, price: 120.251 }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, price: 0 }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, price: Number.NaN }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, ingredientId: "x" }).success, false);
  assert.equal(supplierPriceSchema.safeParse({ ...input, extra: 1 }).success, false);
});

test("rankSupplierQuotes sorts cheapest first and adds the gap", () => {
  const ranked = rankSupplierQuotes([
    { supplier_id: "b", supplier_name: "Beta", price: "150.00", valid_from: "2026-11-01" },
    { supplier_id: "a", supplier_name: "Alfa", price: 120, valid_from: "2026-11-02" },
    { supplier_id: "c", supplier_name: "Ćevap", price: 120, valid_from: "2026-11-03" },
  ]);
  assert.deepEqual(ranked.map((r) => r.supplier_id), ["a", "c", "b"]);
  assert.deepEqual(ranked.map((r) => r.cheapest), [true, true, false]);
  assert.equal(ranked[2].overCheapest, 30);
  assert.equal(ranked[2].overCheapestPercent, 25);
  assert.equal(ranked[0].overCheapest, 0);
});

test("rankSupplierQuotes drops invalid prices and handles empty input", () => {
  assert.deepEqual(rankSupplierQuotes([]), []);
  const ranked = rankSupplierQuotes([
    { supplier_id: "x", supplier_name: "X", price: "abc", valid_from: "2026-11-01" },
    { supplier_id: "y", supplier_name: "Y", price: 10.1, valid_from: "2026-11-01" },
  ]);
  assert.deepEqual(ranked.map((r) => r.supplier_id), ["y"]);
});
