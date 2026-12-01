import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/client";
import { recordSaleRecipes, undoSaleRecipes } from "./actions";

const rpc = vi.fn();
beforeEach(() => {
  rpc.mockReset();
  vi.mocked(createClient).mockReturnValue({ rpc } as never);
});

it("mirrors only positive portions into record_manual_sale", async () => {
  rpc.mockResolvedValue({ data: 2, error: null });
  await expect(recordSaleRecipes({ venueId: "v", saleId: "s", portions: { a: 3, b: 0, c: 1.5 } })).resolves.toBe(2);
  expect(rpc).toHaveBeenCalledWith("record_manual_sale", {
    p_venue_id: "v",
    p_sale_id: "s",
    p_lines: [{ recipe_id: "a", portions: 3 }, { recipe_id: "c", portions: 1.5 }],
  });
});

it("skips the call when nothing was sold and surfaces RPC errors", async () => {
  await expect(recordSaleRecipes({ venueId: "v", saleId: "s", portions: { a: 0 } })).resolves.toBe(0);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { message: "denied" } });
  await expect(undoSaleRecipes({ venueId: "v", saleId: "s" })).rejects.toMatchObject({ message: "denied" });
  expect(rpc).toHaveBeenCalledWith("undo_manual_sale", { p_venue_id: "v", p_sale_id: "s" });
});

it("best-effort wrappers log instead of throwing", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { mirrorSaleRecipes, unmirrorSaleRecipes } = await import("./actions");
  rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "SALE_NOT_FOUND" } });
  await expect(mirrorSaleRecipes({ venueId: "v", saleId: "s", portions: { a: 1 } })).resolves.toBe(false);
  rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "SALE_NOT_UNDONE" } });
  await expect(unmirrorSaleRecipes({ venueId: "v", saleId: "s" })).resolves.toBe(false);
  expect(log).toHaveBeenCalledTimes(2);
  expect(log.mock.calls[0]?.[0]).toContain("recipe_sales mirror failed");
  rpc.mockResolvedValue({ data: 1, error: null });
  await expect(mirrorSaleRecipes({ venueId: "v", saleId: "s", portions: { a: 1 } })).resolves.toBe(true);
  log.mockRestore();
});
