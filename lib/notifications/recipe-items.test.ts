import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/server/action", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/server/action")>(),
  requireActionUser: vi.fn(),
}));

import { requireActionUser } from "@/lib/server/action";
import { replaceRecipeItems } from "./recipe-items";

const recipeId = "11111111-1111-4111-8111-111111111111";
const ingredientId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => vi.resetAllMocks());

it("rejects invalid quantities before any database calls", async () => {
  expect(await replaceRecipeItems({ recipeId, items: [{ ingredient_id: ingredientId, quantity: -1 }] }))
    .toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(requireActionUser).not.toHaveBeenCalled();
});

it("replaces all recipe items through the atomic notification RPC", async () => {
  const saved = [{ id: recipeId, ingredient_id: ingredientId, quantity: 2 }];
  const rpc = vi.fn().mockResolvedValue({ data: saved, error: null });
  vi.mocked(requireActionUser).mockResolvedValue({ supabase: { rpc } } as never);
  const items = [{ ingredient_id: ingredientId, quantity: 2 }];
  expect(await replaceRecipeItems({ recipeId, items })).toEqual({ data: saved });
  expect(rpc).toHaveBeenCalledWith("replace_recipe_items_with_notification", { p_recipe_id: recipeId, p_items: items });
});
