"use server";

import { z } from "zod";
import { actionData, actionError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { getEntitlements } from "@/lib/plan/entitlements";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { HACCP_POINT_TYPES, isOutOfRange } from "./limits";

const optionalText = z.string().trim().max(500).nullable().optional().default(null)
  .transform((value) => value || null);

const addHaccpEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("temperature"),
    workspaceId: z.string().uuid(),
    pointType: z.enum(HACCP_POINT_TYPES),
    point: z.string().trim().min(1, "Upiši uređaj ili proizvod.").max(120),
    temperatureC: z.number().finite().min(-60).max(300)
      .refine((value) => Math.round(value * 10) / 10 === value, "Najviše jedna decimala."),
    correctiveAction: optionalText,
    note: optionalText,
  }).strict().superRefine((value, ctx) => {
    if (isOutOfRange(value.pointType, value.temperatureC) && !value.correctiveAction) {
      ctx.addIssue({
        code: "custom",
        message: "Temperatura je van granice — upiši korektivnu meru.",
        path: ["correctiveAction"],
      });
    }
  }),
  z.object({
    kind: z.literal("cleaning"),
    workspaceId: z.string().uuid(),
    point: z.string().trim().min(1, "Upiši šta je očišćeno.").max(120),
    note: optionalText,
  }).strict(),
]);

export async function addHaccpEntry(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = parseActionInput(addHaccpEntrySchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember("cook", parsed.data.workspaceId);
  if ("error" in member) return member;
  let plan;
  try {
    plan = await readWorkspacePlan(member.supabase, member.workspaceId);
  } catch {
    return actionError("INTERNAL_ERROR", "Prava radnog prostora nisu dostupna.");
  }
  if (!getEntitlements(plan).haccp) {
    return actionError("UPGRADE_REQUIRED", "Evidencija bezbednosti hrane je dostupna od Pro paketa.");
  }

  const entry = parsed.data;
  const { data, error } = await member.supabase
    .from("haccp_entries")
    .insert({
      workspace_id: member.workspaceId,
      kind: entry.kind,
      point: entry.point,
      point_type: entry.kind === "temperature" ? entry.pointType : null,
      temperature_c: entry.kind === "temperature" ? entry.temperatureC : null,
      corrective_action: entry.kind === "temperature" ? entry.correctiveAction : null,
      note: entry.note,
      created_by: member.user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[haccp-add]", error?.code, error?.message);
    if (error?.code === "42501") return actionError("FORBIDDEN", "Nemaš dozvolu za ovu radnju.");
    return actionError("INTERNAL_ERROR", "Unos nije sačuvan. Pokušaj ponovo.");
  }
  return actionData({ id: String(data.id) });
}
