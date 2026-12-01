import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/workspace/server", () => ({
  requireWorkspaceMember: vi.fn(async () => ({ error: { code: "UNAUTHORIZED", message: "x" } })),
}));

import { applyEditedQuantities } from "@/lib/purchase-orders/qty";
import { createStockRequest, rejectStockRequest } from "./actions";
import { buildShoppingList, firstName, groupShoppingRows, rowEstimate, shoppingCount } from "./list";

const today = "2026-12-01";
const ingredients = [
  { id: "mleko", name: "Mleko", unit: "l", price: 100, supplierId: "s1", packSize: null },
  { id: "jaja", name: "Jaja", unit: "kom", price: 20, supplierId: null, packSize: 10 },
  { id: "so", name: "So", unit: "kg", price: 50, supplierId: "s2", packSize: null },
  { id: "ulje", name: "Ulje", unit: "l", price: 300, supplierId: "s1", packSize: null },
];
const members = [
  { userId: "u-cook", firstName: "Marko", role: "cook" },
  { userId: "u-chef", firstName: "Ana", role: "chef" },
];

describe("Trebovanje shopping list (§9.7)", () => {
  const rows = buildShoppingList({
    today,
    ingredients,
    members,
    levels: [
      { ingredientId: "mleko", qty: 2, min: 5, usedToday: 0, usedOn: today },
      { ingredientId: "jaja", qty: 0, min: 0, usedToday: 0, usedOn: today },
      { ingredientId: "so", qty: 10, min: 1, usedToday: 0, usedOn: today },
      { ingredientId: "ulje", qty: 1, min: 3, usedToday: 2, usedOn: today },
    ],
    requests: [
      { id: "r1", ingredientId: "mleko", qty: 4, reason: "za vikend", requestedBy: "u-cook" },
      { id: "r2", ingredientId: "so", qty: 2, reason: null, requestedBy: "u-chef" },
    ],
  });
  const byId = new Map(rows.map((r) => [r.ingredientId, r]));

  it("merges automatic + request rows into one row with the larger qty (D16)", () => {
    const mleko = byId.get("mleko")!;
    expect(mleko.sources).toEqual(["nisko", "zahtev"]);
    expect(mleko.qty).toBe(4);
    expect(mleko.automatic).toBe(true);
    expect(mleko.requesterNames).toEqual(["Marko"]);
    expect(mleko.fromCook).toBe(true);
    expect(mleko.reasons).toEqual(["za vikend"]);
  });

  it("marks out-of-stock and < 1 shift as urgent; request-only rows are not automatic", () => {
    expect(byId.get("jaja")).toMatchObject({ sources: ["nestalo"], urgent: true });
    expect(byId.get("ulje")).toMatchObject({ urgent: true, qty: 2 });
    expect(byId.get("mleko")!.urgent).toBe(false);
    expect(byId.get("so")).toMatchObject({ automatic: false, sources: ["zahtev"], qty: 2, fromCook: false });
    expect(rows[0].urgent).toBe(true);
  });

  it("groups by supplier with 'Bez dobavljača' last (D28)", () => {
    const groups = groupShoppingRows(rows, new Map([["s1", "Metro"], ["s2", "Agro"]]));
    expect(groups.map((g) => g.supplierName)).toEqual(["Agro", "Metro", null]);
    expect(groups[1].rows.map((r) => r.ingredientId).sort()).toEqual(["mleko", "ulje"]);
  });

  it("estimates and counts the badge", () => {
    expect(rowEstimate({ price: 100 }, 2.5)).toBe(250);
    expect(shoppingCount(
      [{ ingredientId: "a", qty: 0, min: 0 }, { ingredientId: "b", qty: 1, min: 2 }, { ingredientId: "c", qty: 5, min: 1 }],
      ["b", "d"],
    )).toBe(3);
    expect(firstName("  Petar Petrović ")).toBe("Petar");
  });

  it("applies edited quantities to purchase-order lines", () => {
    const lines = [
      { ingredientId: "a", name: "A", unit: "kg", qty: 2, supplierId: null },
      { ingredientId: "b", name: "B", unit: "kg", qty: 1, supplierId: null },
    ];
    expect(applyEditedQuantities(lines, new Map([["a", 3.25]]))).toEqual([
      { ...lines[0], qty: 3.25 },
      lines[1],
    ]);
  });
});

describe("Trebovanje actions input validation", () => {
  it("rejects bad input before auth", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    await expect(createStockRequest({ ingredientId: id, qty: 0, neededBy: "sutra_ujutru" }))
      .resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    await expect(createStockRequest({ ingredientId: id, qty: 1, neededBy: "odmah" }))
      .resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    await expect(createStockRequest({ ingredientId: id, qty: 1, neededBy: "za_vikend", reason: "x".repeat(201) }))
      .resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    await expect(createStockRequest({ ingredientId: id, qty: 1, neededBy: "za_vikend" }))
      .resolves.toMatchObject({ error: { code: "UNAUTHORIZED" } });
    await expect(rejectStockRequest({ requestId: "nope" }))
      .resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});
