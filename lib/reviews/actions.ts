"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { REPLY_MAX_LENGTH, isLocationName, type LocationOption } from "@/lib/reviews/google";
import {
  CONNECTION_COLUMNS,
  GoogleApiError,
  accessTokenFor,
  markConnectionError,
  openToken,
  putReply,
  reviewsAdmin,
  revokeToken,
  syncConnection,
  type ConnectionRow,
} from "@/lib/reviews/google-server";
import { actionData, actionError, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";

const SYNC_THROTTLE_MS = 2 * 60_000;

/** Menadžer+ aktivnog workspace-a sa paketom koji uključuje recenzije. */
async function requireReviewManager() {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const { data: allowed } = await member.supabase.rpc("workspace_has_feature", {
    p_workspace_id: member.workspaceId,
    p_feature: "reviewAlerts",
  });
  if (allowed !== true) return actionError("UPGRADE_REQUIRED", "Google recenzije su deo Starter paketa i višeg.");
  return member;
}

async function loadConnection(workspaceId: string) {
  const admin = reviewsAdmin();
  const { data, error } = await admin
    .from("google_connections")
    .select(`${CONNECTION_COLUMNS}, locations`)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  return { admin, connection: data as (ConnectionRow & { locations: LocationOption[] }) | null, error };
}

const chooseLocationSchema = z.object({
  locationName: z.string().refine(isLocationName, "Neispravna lokacija."),
}).strict();

export async function chooseReviewLocation(input: unknown): Promise<ActionResult<{ synced: boolean }>> {
  const member = await requireReviewManager();
  if ("error" in member) return member;
  const parsed = parseActionInput(chooseLocationSchema, input);
  if ("error" in parsed) return parsed;

  const { admin, connection, error } = await loadConnection(member.workspaceId);
  if (error) return internalError("reviews:choose", error);
  if (!connection) return actionError("NOT_FOUND", "Google nalog nije povezan.");
  // Samo lokacija koju je Google ponudio pri povezivanju.
  const option = (Array.isArray(connection.locations) ? connection.locations : [])
    .find((location) => location.name === parsed.data.locationName);
  if (!option) return actionError("VALIDATION_ERROR", "Lokacija nije među ponuđenima.");

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from("google_connections")
    .update({
      status: "active",
      location_name: option.name,
      location_title: option.title,
      locations: [],
      connected_at: now,
      last_sync_at: null,
      last_error: null,
      updated_at: now,
    })
    .eq("id", connection.id)
    .select(CONNECTION_COLUMNS)
    .single();
  if (updateError || !updated) return internalError("reviews:choose", updateError);

  const synced = await syncConnection(admin, updated as ConnectionRow).then(() => true, () => false);
  revalidatePath("/recenzije");
  return actionData({ synced });
}

export async function syncReviewsNow(): Promise<ActionResult<{ fetched: number; alerted: number }>> {
  const member = await requireReviewManager();
  if ("error" in member) return member;
  const { admin, connection, error } = await loadConnection(member.workspaceId);
  if (error) return internalError("reviews:sync", error);
  if (!connection || connection.status !== "active") return actionError("NOT_FOUND", "Google nalog nije povezan.");
  if (connection.last_sync_at && Date.now() - Date.parse(connection.last_sync_at) < SYNC_THROTTLE_MS) {
    return actionError("RATE_LIMITED", "Recenzije su upravo osvežene. Pokušaj za par minuta.");
  }
  try {
    const result = await syncConnection(admin, connection);
    revalidatePath("/recenzije");
    return actionData(result);
  } catch {
    revalidatePath("/recenzije");
    return actionError("INTERNAL_ERROR", "Google trenutno ne odgovara. Pokušaj ponovo kasnije.");
  }
}

export async function disconnectGoogleReviews(): Promise<ActionResult<{ disconnected: true }>> {
  const member = await requireReviewManager();
  if ("error" in member) return member;
  const { admin, connection, error } = await loadConnection(member.workspaceId);
  if (error) return internalError("reviews:disconnect", error);
  if (!connection) return actionData({ disconnected: true });

  try {
    await revokeToken(openToken(connection.token_ciphertext, connection.workspace_id));
  } catch {
    // Token se ne može dešifrovati (npr. promenjen ključ) — vezu svejedno brišemo.
  }
  const { error: deleteError } = await admin.from("google_connections").delete().eq("id", connection.id);
  if (deleteError) return internalError("reviews:disconnect", deleteError);
  revalidatePath("/recenzije");
  return actionData({ disconnected: true });
}

const replySchema = z.object({
  reviewId: z.string().uuid(),
  comment: z.string().trim().min(1, "Upiši odgovor.").max(REPLY_MAX_LENGTH, "Odgovor je predugačak."),
}).strict();

export async function replyToReview(input: unknown): Promise<ActionResult<{ reviewId: string }>> {
  const member = await requireReviewManager();
  if ("error" in member) return member;
  const parsed = parseActionInput(replySchema, input);
  if ("error" in parsed) return parsed;

  const { admin, connection, error } = await loadConnection(member.workspaceId);
  if (error) return internalError("reviews:reply", error);
  if (!connection || connection.status !== "active" || !connection.location_name) {
    return actionError("NOT_FOUND", "Google nalog nije povezan.");
  }
  const { data: review, error: reviewError } = await admin
    .from("google_reviews")
    .select("id, google_review_id")
    .eq("id", parsed.data.reviewId)
    .eq("workspace_id", member.workspaceId)
    .maybeSingle();
  if (reviewError) return internalError("reviews:reply", reviewError);
  if (!review) return actionError("NOT_FOUND", "Recenzija nije pronađena.");

  try {
    const accessToken = await accessTokenFor(openToken(connection.token_ciphertext, connection.workspace_id));
    await putReply(connection.location_name, (review as { google_review_id: string }).google_review_id, parsed.data.comment, accessToken);
  } catch (err) {
    if (err instanceof GoogleApiError && err.revoked) {
      await markConnectionError(admin, connection.id, "Google pristup je opozvan. Poveži nalog ponovo.", true);
      revalidatePath("/recenzije");
      return actionError("FORBIDDEN", "Google pristup je opozvan. Poveži nalog ponovo.");
    }
    console.error("[reviews:reply]", err instanceof Error ? err.message : err);
    return actionError("INTERNAL_ERROR", "Google nije prihvatio odgovor. Pokušaj ponovo.");
  }

  const now = new Date().toISOString();
  await admin.from("google_reviews")
    .update({ reply_comment: parsed.data.comment, reply_updated_at: now })
    .eq("id", parsed.data.reviewId)
    .eq("workspace_id", member.workspaceId);
  // Odgovorena loša recenzija više nije otvoreno upozorenje.
  await admin.from("alerts")
    .update({ read_at: now })
    .eq("workspace_id", member.workspaceId)
    .eq("kind", "review_negative")
    .eq("subject_id", parsed.data.reviewId)
    .is("read_at", null);
  revalidatePath("/recenzije");
  return actionData({ reviewId: parsed.data.reviewId });
}
