import { expect, it } from "vitest";
import { wasteMonthSchema } from "./schemas";
import { wasteMonthBounds } from "./period";

it("selects an entire Belgrade calendar month, including leap days", () => {
  expect(wasteMonthBounds("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  expect(wasteMonthBounds("2025-02")).toEqual({ from: "2025-02-01", to: "2025-02-28" });
  expect(wasteMonthSchema.safeParse("2025-13").success).toBe(false);
  expect(wasteMonthSchema.safeParse("0000-01").success).toBe(false);
});
