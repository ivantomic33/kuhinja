"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionData, actionError, parseActionInput, requireActionUser, internalError } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { STORAGE_LOCATIONS } from "./types";

const updateStockLocationSchema = z.object({
  venueId: z.string().uuid(),
  levelId: z.string().uuid(),
  location: z.enum(STORAGE_LOCATIONS).nullable(),
}).strict();

/** Set or clear the storage location of one stock item (chef+, §6.1). */
export async function updateStockLocation(input: unknown) {
  const parsed = parseActionInput(updateStockLocationSchema, input);
  if ("error" in parsed) return parsed;
  const { venueId, levelId, location } = parsed.data;

  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const { data: venue, error: venueError } = await auth.supabase
    .from("venues")
    .select("workspace_id")
    .eq("id", venueId)
    .maybeSingle();
  if (venueError) return internalError("stock/location-actions", venueError);
  if (!venue?.workspace_id) return actionError("NOT_FOUND", "Lokal nije pronađen.");

  const member = await requireWorkspaceMember("chef", String(venue.workspace_id), auth);
  if ("error" in member) return member;

  const { data, error } = await member.supabase
    .from("stock_levels")
    .update({ storage_location: location })
    .eq("id", levelId)
    .eq("venue_id", venueId)
    .eq("workspace_id" as "id", member.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return internalError("stock/location-actions", error);
  if (!data) return actionError("NOT_FOUND", "Stavka nije pronađena.");

  revalidatePath("/skladiste");
  revalidatePath("/trebovanje");
  return actionData({ levelId, location });
}
