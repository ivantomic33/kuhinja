"use server";

import { revalidatePath } from "next/cache";
import {
  actionData,
  actionError,
  internalError,
  parseActionInput,
  type ActionResult,
} from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { supplierPriceSchema } from "./schemas";

/** Saves one price per ingredient, supplier and effective date (chef+). */
export async function saveSupplierPrice(input: unknown): Promise<ActionResult<null>> {
  const parsed = parseActionInput(supplierPriceSchema, input);
  if ("error" in parsed) return parsed;

  const { workspaceId, ingredientId, supplierId, price, validFrom } = parsed.data;
  const member = await requireWorkspaceMember("chef", workspaceId);
  if ("error" in member) return member;
  if (member.workspaceId !== workspaceId) {
    return actionError("FORBIDDEN", "Nemaš pristup ovom radnom prostoru.");
  }

  const { error } = await member.supabase.from("supplier_prices").upsert(
    {
      workspace_id: workspaceId,
      ingredient_id: ingredientId,
      supplier_id: supplierId,
      price,
      valid_from: validFrom,
    },
    { onConflict: "ingredient_id,supplier_id,valid_from" },
  );
  if (error) {
    if (error.code === "23503") {
      return actionError("VALIDATION_ERROR", "Sastojak ili dobavljač nisu pronađeni.");
    }
    return internalError("suppliers/actions", error);
  }
  revalidatePath("/suppliers");
  return actionData(null);
}
