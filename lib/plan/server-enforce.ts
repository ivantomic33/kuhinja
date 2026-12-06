/**
 * Server-only plan limit checks.
 * Reads effective billing entitlements from the database.
 */

import {
  enforceIngredientLimit,
  enforceRecipeLimit,
  enforceStockItemLimit,
  enforceTemplateLimit,
  toLimitReachedActionError,
  type EnforceResult,
} from "@/lib/plan/enforce";
import { LIMIT_REACHED } from "@/lib/plan/limit-error";
import {
  actionError,
  type ActionError,
  type ActionUserContext,
} from "@/lib/server/action";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import type { Plan } from "@/lib/supabase/plan";

export type LimitActionError = ActionError & {
  error: ActionError["error"] & {
    code: typeof LIMIT_REACHED;
    resource?: string;
  };
};

function asActionError(result: EnforceResult): true | LimitActionError {
  if (result.ok) return true;
  const mapped = toLimitReachedActionError(result);
  return {
    error: {
      code: LIMIT_REACHED,
      message: mapped.error.message,
      resource: mapped.error.resource,
    },
  };
}

/** Match the workspace whose rows are being created, including invited staff. */
async function getServerPlanForVenue(ctx: ActionUserContext, venueId: string): Promise<Plan | ActionError> {
  const { data, error } = await ctx.supabase.from("venues")
    .select("workspace_id").eq("id", venueId).maybeSingle();
  if (error || !data) return actionError("FORBIDDEN", "Could not verify venue access.");
  try {
    return await readWorkspacePlan(ctx.supabase, data.workspace_id);
  } catch {
    return actionError("INTERNAL_ERROR", "Could not verify plan limits.");
  }
}

async function countRows(
  ctx: ActionUserContext,
  table: "ingredients" | "recipes" | "checklist_templates" | "stock_levels",
  venueId: string
): Promise<number | ActionError> {
  const { count, error } = await ctx.supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("venue_id", venueId);

  if (error) {
    return actionError("INTERNAL_ERROR", "Could not verify plan limits.");
  }
  return count ?? 0;
}

export async function assertCanCreateIngredient(
  ctx: ActionUserContext,
  venueId: string
): Promise<true | LimitActionError | ActionError> {
  const [plan, count] = await Promise.all([getServerPlanForVenue(ctx, venueId), countRows(ctx, "ingredients", venueId)]);
  if (typeof plan !== "string") return plan;
  if (typeof count !== "number") return count;
  return asActionError(enforceIngredientLimit(plan, count));
}

export async function assertCanCreateRecipe(
  ctx: ActionUserContext,
  venueId: string
): Promise<true | LimitActionError | ActionError> {
  const [plan, count] = await Promise.all([getServerPlanForVenue(ctx, venueId), countRows(ctx, "recipes", venueId)]);
  if (typeof plan !== "string") return plan;
  if (typeof count !== "number") return count;
  return asActionError(enforceRecipeLimit(plan, count));
}

export async function assertCanCreateTemplate(
  ctx: ActionUserContext,
  venueId: string
): Promise<true | LimitActionError | ActionError> {
  const [plan, count] = await Promise.all([getServerPlanForVenue(ctx, venueId), countRows(ctx, "checklist_templates", venueId)]);
  if (typeof plan !== "string") return plan;
  if (typeof count !== "number") return count;
  return asActionError(enforceTemplateLimit(plan, count));
}

export async function assertCanAddStockItems(
  ctx: ActionUserContext,
  venueId: string,
  newItemCount: number
): Promise<true | LimitActionError | ActionError> {
  const [plan, count] = await Promise.all([getServerPlanForVenue(ctx, venueId), countRows(ctx, "stock_levels", venueId)]);
  if (typeof plan !== "string") return plan;
  if (typeof count !== "number") return count;
  return asActionError(enforceStockItemLimit(plan, count, newItemCount));
}

export async function assertCanUsePriceHistory(ctx: ActionUserContext, venueId: string): Promise<true | ActionError> {
  const plan = await getServerPlanForVenue(ctx, venueId);
  if (typeof plan !== "string") return plan;
  return plan === "free" ? actionError("UPGRADE_REQUIRED", "Za istoriju cena potreban je Pro paket.") : true;
}
