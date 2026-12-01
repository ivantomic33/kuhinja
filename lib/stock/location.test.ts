import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/server/action", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/action")>()),
  requireActionUser: vi.fn(async () => ({ error: { code: "UNAUTHORIZED", message: "x" } })),
}));

import { mergeStockRows } from "./actions";
import { updateStockLocation } from "./location-actions";
import { keepStockSnapshot } from "./read";
import { STORAGE_LOCATIONS, toStorageLocation } from "./types";

const venueId = "11111111-1111-4111-8111-111111111111";
const levelId = "22222222-2222-4222-8222-222222222222";

describe("storage location (PR 3)", () => {
  it("accepts only the three DB values", () => {
    expect(STORAGE_LOCATIONS).toEqual(["frizider", "magacin", "zamrzivac"]);
    expect(toStorageLocation("magacin")).toBe("magacin");
    expect(toStorageLocation("podrum")).toBeNull();
    expect(toStorageLocation(null)).toBeNull();
  });

  it("maps storage_location and supplier name into stock rows", () => {
    const [withLevel, without] = mergeStockRows({
      venueId,
      ingredients: [
        { id: "a", name: "Mleko", unit: "l", price: 100, supplierName: "Mlekara" },
        { id: "b", name: "So", unit: "kg", price: 50 },
      ],
      levels: [{
        id: levelId, venue_id: venueId, ingredient_id: "a", qty: 2, min_qty: 1,
        used_today: 0, used_on: "2026-12-01", storage_location: "frizider",
      }],
    });
    expect(withLevel).toMatchObject({ location: "frizider", supplierName: "Mlekara", hasLevel: true });
    expect(without).toMatchObject({ location: null, supplierName: null, hasLevel: false });
  });

  it("refreshes the snapshot when only the location changed", () => {
    const rows = mergeStockRows({
      venueId,
      ingredients: [{ id: "a", name: "Mleko", unit: "l", price: 100 }],
      levels: [{ id: levelId, venue_id: venueId, ingredient_id: "a", qty: 2, min_qty: 1, used_today: 0, used_on: "2026-12-01" }],
    });
    const moved = rows.map((row) => ({ ...row, location: "magacin" as const }));
    expect(keepStockSnapshot(rows, moved)).toBe(moved);
    expect(keepStockSnapshot(rows, rows.map((row) => ({ ...row })))).toBe(rows);
  });

  it("rejects invalid input before touching auth or the database", async () => {
    await expect(updateStockLocation({ venueId, levelId, location: "podrum" })).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
    await expect(updateStockLocation({ venueId, levelId, location: "magacin", extra: 1 })).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
    await expect(updateStockLocation({ venueId, levelId, location: null })).resolves.toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
  });
});
