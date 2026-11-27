"use server";

import { z } from "zod";
import { recipeItemInsertSchema } from "@/lib/schemas/domain";
import { actionData, actionError, parseActionInput, requireActionUser } from "@/lib/server/action";

const replacementSchema = z.object({
  recipeId: z.string().uuid(),
  items: z.array(recipeItemInsertSchema.omit({ recipe_id: true })).min(1).max(500),
}).strict();

type SavedItem = { id: string; ingredient_id: string; quantity: number };

export async function replaceRecipeItems(input: unknown) {
  const parsed = parseActionInput(replacementSchema, input);
  if ("error" in parsed) return parsed;
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const { data, error } = await auth.supabase.rpc("replace_recipe_items_with_notification", {
    p_recipe_id: parsed.data.recipeId,
    p_items: parsed.data.items,
  });
  if (error || !Array.isArray(data)) {
    return actionError(error?.code === "42501" ? "FORBIDDEN" : "INTERNAL_ERROR", "Stavke recepta nisu sačuvane.");
  }

  return actionData(data as SavedItem[]);
}
