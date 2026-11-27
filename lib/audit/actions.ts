"use server";

import { z } from "zod";
import { actionData, actionError, parseActionInput } from "@/lib/server/action";
import { createClient } from "@/lib/supabase/server";

const ingredientIdsSchema = z.array(z.string().uuid()).min(1).max(500);

export async function loadPriceAudit(input: unknown) {
  const parsed = parseActionInput(ingredientIdsSchema, input);
  if ("error" in parsed) return parsed;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ingredient_price_history")
    .select("id, ingredient_id, price, recorded_at, changed_by, changed_by_name")
    .in("ingredient_id", parsed.data)
    .order("recorded_at", { ascending: false })
    .limit(20);
  if (error) return actionError("INTERNAL_ERROR", "Istorija cena nije učitana.");
  return actionData(data ?? []);
}
