"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { actionData, actionError, parseActionInput, type ActionUserContext } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { NEEDED_BY } from "./types";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

const createStockRequestSchema = z.object({
  ingredientId: z.string().uuid(),
  qty: z.number().finite().positive().max(100000),
  neededBy: z.enum(NEEDED_BY),
  reason: z.string().trim().max(200).optional().nullable(),
}).strict();

const rejectStockRequestSchema = z.object({ requestId: z.string().uuid() }).strict();

type Supabase = ActionUserContext["supabase"];

/** Active venue = the oldest venue of the active workspace (same rule as the shell). */
async function activeVenueId(supabase: Supabase, workspaceId: string): Promise<string | null> {
  const { data } = await supabase
    .from("venues")
    .select("id")
    .eq("workspace_id" as "id", workspaceId)
    .order("created_at", { ascending: true })
    .limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

function mapRequestError(message: string) {
  if (message.includes("TOO_MANY_PENDING")) return actionError("LIMIT_REACHED", t.tooManyPending);
  if (message.includes("INGREDIENT_NOT_FOUND")) return actionError("NOT_FOUND", t.ingredientMissing);
  if (message.includes("INVALID_")) return actionError("VALIDATION_ERROR", t.invalidRequest);
  if (message.toLowerCase().includes("access denied")) return actionError("FORBIDDEN", t.forbidden);
  return actionError("INTERNAL_ERROR", t.sendError);
}

/** Cook "Pošalji šefu" and chef "Dodaj stavku" (§6.2). */
export async function createStockRequest(input: unknown) {
  const parsed = parseActionInput(createStockRequestSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember("cook");
  if ("error" in member) return member;
  if (!can(member.role, "stock_request")) return actionError("FORBIDDEN", t.forbidden);

  const venueId = await activeVenueId(member.supabase, member.workspaceId);
  if (!venueId) return actionError("NOT_FOUND", t.noVenue);

  const { data, error } = await member.supabase.rpc("create_stock_request", {
    p_venue_id: venueId,
    p_ingredient_id: parsed.data.ingredientId,
    p_qty: Math.round(parsed.data.qty * 1000) / 1000,
    p_needed_by: parsed.data.neededBy,
    p_reason: parsed.data.reason?.trim() || null,
  });
  if (error) return mapRequestError(error.message ?? "");

  revalidatePath("/trebovanje");
  return actionData({ id: String(data) });
}

/** Chef ✕ on a request row: status odbijeno, kept for the cook's history (D17). */
export async function rejectStockRequest(input: unknown) {
  const parsed = parseActionInput(rejectStockRequestSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember("chef");
  if ("error" in member) return member;

  const { data, error } = await member.supabase
    .from("stock_requests")
    .update({ status: "odbijeno", decided_by: member.user.id, decided_at: new Date().toISOString() })
    .eq("id", parsed.data.requestId)
    .eq("workspace_id", member.workspaceId)
    .eq("status", "na_cekanju")
    .select("id")
    .maybeSingle();
  if (error) return actionError("INTERNAL_ERROR", t.sendError);
  if (!data) return actionError("NOT_FOUND", t.requestMissing);

  revalidatePath("/trebovanje");
  return actionData({ id: parsed.data.requestId });
}
