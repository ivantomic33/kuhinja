"use server";

import { z } from "zod";
import { actionData, actionError, parseActionInput, requireActionUser } from "@/lib/server/action";
import { stripeSubscriptionStatus } from "./stripe-event";

const requestSchema = z.object({ limit: z.number().int().min(1).max(20).default(10) }).strict();
const stripeRowSchema = z.object({
  id: z.string().uuid(),
  status: stripeSubscriptionStatus,
  current_period_end: z.string().nullable(),
  cancel_at_period_end: z.boolean(),
});

export async function loadStripeSubscriptions(input: unknown = {}) {
  const parsed = parseActionInput(requestSchema, input);
  if ("error" in parsed) return parsed;
  const auth = await requireActionUser();
  if ("error" in auth) return auth;
  const { data, error } = await auth.supabase.from("subscriptions")
    .select("id, status, current_period_end, cancel_at_period_end")
    .eq("user_id", auth.user.id)
    .not("stripe_subscription_id", "is", null)
    .order("updated_at", { ascending: false })
    .limit(parsed.data.limit);

  const rows = stripeRowSchema.array().safeParse(data);
  if (error || !rows.success) return actionError("INTERNAL_ERROR", "Status Stripe pretplate nije učitan.");
  return actionData(rows.data);
}
