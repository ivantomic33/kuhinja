import { expect, it, vi } from "vitest";

vi.mock("@/lib/workspace/server", () => ({ requireWorkspaceMember: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { saveSupplierPrice } from "./actions";
import { requireWorkspaceMember } from "@/lib/workspace/server";

const input = {
  workspaceId: "11111111-1111-4111-8111-111111111111",
  ingredientId: "22222222-2222-4222-8222-222222222222",
  supplierId: "33333333-3333-4333-8333-333333333333",
  price: 120.25,
  validFrom: "2026-11-27",
};

it("rejects an invalid date or precision before calling Supabase", async () => {
  expect(await saveSupplierPrice({ ...input, validFrom: "2026-02-31" })).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(await saveSupplierPrice({ ...input, price: 120.251 })).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(requireWorkspaceMember).not.toHaveBeenCalled();
});

it("saves one price per ingredient, supplier and effective date", async () => {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  vi.mocked(requireWorkspaceMember).mockResolvedValue({
    workspaceId: input.workspaceId,
    supabase: { from: vi.fn(() => ({ upsert })) },
  } as never);
  expect(await saveSupplierPrice(input)).toEqual({ data: null });
  expect(requireWorkspaceMember).toHaveBeenCalledWith("chef", input.workspaceId);
  expect(upsert).toHaveBeenCalledWith({
    workspace_id: input.workspaceId, ingredient_id: input.ingredientId, supplier_id: input.supplierId,
    price: input.price, valid_from: input.validFrom,
  }, { onConflict: "ingredient_id,supplier_id,valid_from" });
});
