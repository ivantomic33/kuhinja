"use server";

import { z } from "zod";
import { actionData, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { workspaceIdSchema } from "@/lib/schemas/workspace";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { TEAM_MESSAGE_MAX, toTeamMessage, type TeamMessage } from "@/lib/workspace/team-chat";

const sendSchema = z.object({
  workspaceId: workspaceIdSchema,
  body: z.string().trim().min(1, "Poruka je prazna.").max(TEAM_MESSAGE_MAX, "Poruka je preduga."),
});

/** Any member (cook and up) may post; RLS checks membership again and stamps user_id. */
export async function sendTeamMessageAction(input: unknown): Promise<ActionResult<TeamMessage>> {
  const parsed = parseActionInput(sendSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("cook", parsed.data.workspaceId);
  if ("error" in access) return access;

  const { data, error } = await access.supabase
    .from("team_messages")
    .insert({ workspace_id: access.workspaceId, body: parsed.data.body })
    .select("id, user_id, body, created_at")
    .single();
  if (error || !data) return internalError("team-chat.send", error);
  return actionData(toTeamMessage(data));
}
