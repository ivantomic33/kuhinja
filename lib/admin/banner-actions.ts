"use server";

import { z } from "zod";
import { actionData, isActionError, parseActionInput, requireActionUser, type ActionResult } from "@/lib/server/action";

/** Hide one admin banner for the signed-in user only (§18 Q5 default). */
export async function dismissBannerAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ id: z.string().uuid() }).strict(), input);
  if ("error" in parsed) return parsed;
  const ctx = await requireActionUser();
  if (isActionError(ctx)) return ctx;
  const { error } = await ctx.supabase.rpc("dismiss_admin_banner", { p_banner: parsed.data.id });
  if (error) console.error("[banner:dismiss]", error.code, error.message);
  return actionData({ ok: true });
}
