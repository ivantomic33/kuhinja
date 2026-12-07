"use server";

import { revalidatePath } from "next/cache";
import {
  actionData,
  actionError,
  parseActionInput,
  requireActionUser,
  type ActionResult,
} from "@/lib/server/action";
import { z } from "zod";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import {
  updateVenueFoodCostTargetSchema,
  type VenueFoodCostTarget,
} from "./food-cost-target";

const renameCopy = settingsPagesSr.restoran.renameErrors;

const updateVenueNameSchema = z.object({
  venueId: z.string().uuid(),
  name: z.string().trim().min(1, "Upiši naziv lokala.").max(80, "Naziv može imati najviše 80 znakova."),
});

/**
 * Rename a venue (Podešavanja · Restoran, D14). Manager+ in the active
 * workspace; the venue must belong to that workspace. Only `venues.name`
 * is written (existing column + grant, no schema change).
 */
export async function updateVenueNameAction(
  input: unknown,
): Promise<ActionResult<{ name: string }>> {
  const parsed = parseActionInput(updateVenueNameSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember("manager");
  if ("error" in member) {
    return member.error.code === "FORBIDDEN" ? actionError("FORBIDDEN", renameCopy.forbidden) : member;
  }

  const { venueId, name } = parsed.data;
  const { data, error } = await member.supabase
    .from("venues")
    .update({ name })
    .eq("id", venueId)
    .eq("workspace_id", member.workspaceId)
    .select("name");

  if (error) {
    if (error.code === "42501") return actionError("FORBIDDEN", renameCopy.forbidden);
    return actionError("INTERNAL_ERROR", renameCopy.failed);
  }
  const row = data?.[0];
  if (!row) return actionError("NOT_FOUND", renameCopy.notFound);

  revalidatePath("/", "layout");
  return actionData({ name: String(row.name) });
}

/**
 * Update a venue's target food cost band. Only the two target columns are
 * written; RLS policy `venues_update_manager` (workspace manager+) decides
 * whether the row is visible for update, and the column grant only allows
 * `name` + the target columns. A denied update returns zero rows → FORBIDDEN.
 */
export async function updateVenueFoodCostTargetAction(
  input: unknown,
): Promise<ActionResult<VenueFoodCostTarget>> {
  const parsed = parseActionInput(updateVenueFoodCostTargetSchema, input);
  if ("error" in parsed) return parsed;

  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const { venueId, min, max } = parsed.data;
  const { data, error } = await auth.supabase
    .from("venues")
    .update({ target_food_cost_min_pct: min, target_food_cost_max_pct: max })
    .eq("id", venueId)
    .select("target_food_cost_min_pct, target_food_cost_max_pct");

  if (error) {
    if (error.code === "42501") return actionError("FORBIDDEN", "Nemaš dozvolu da menjaš cilj.");
    if (error.code === "23514") return actionError("VALIDATION_ERROR", "Donja granica mora biti manja od gornje.");
    return actionError("INTERNAL_ERROR", "Čuvanje nije uspelo.");
  }
  const row = data?.[0];
  if (!row) return actionError("FORBIDDEN", "Nemaš dozvolu da menjaš cilj.");

  revalidatePath("/dashboard");
  revalidatePath("/recipes");
  return actionData({
    min: Number(row.target_food_cost_min_pct),
    max: Number(row.target_food_cost_max_pct),
  });
}

const updatePoTemplateSchema = z.object({
  venueId: z.string().uuid(),
  template: z.string().max(2000, settingsPagesSr.restoran.poTemplateTooLong),
});

/** Save the supplier message template (manager+). Empty or default text clears it to null. */
export async function updatePoMessageTemplateAction(
  input: unknown,
): Promise<ActionResult<{ template: string | null }>> {
  const parsed = parseActionInput(updatePoTemplateSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember("manager");
  if ("error" in member) {
    return member.error.code === "FORBIDDEN" ? actionError("FORBIDDEN", renameCopy.forbidden) : member;
  }

  const template = parsed.data.template.trim() ? parsed.data.template : null;
  const { data, error } = await member.supabase
    .from("venues")
    .update({ po_message_template: template })
    .eq("id", parsed.data.venueId)
    .eq("workspace_id" as "id", member.workspaceId)
    .select("id");

  if (error) {
    if (error.code === "42501") return actionError("FORBIDDEN", renameCopy.forbidden);
    return actionError("INTERNAL_ERROR", renameCopy.failed);
  }
  if (!data?.[0]) return actionError("NOT_FOUND", renameCopy.notFound);
  return actionData({ template });
}
