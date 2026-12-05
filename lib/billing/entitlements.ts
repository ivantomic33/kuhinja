import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { billingPlans, normalizeBillingPlan, subscriptionStatuses } from "@/supabase/functions/_shared/entitlements";
import { isEntitledPaddleStatus } from "./paddle-status";
import { PLANS, type BillingFeature } from "./plans";

const features = Object.keys(PLANS.free.features) as BillingFeature[];
// A feature the DB does not send yet reads as off; a missing key must not fail the parse and drop the plan to Free.
const featureSchema = z.object(
  Object.fromEntries(features.map((feature) => [feature, z.boolean().default(false)])) as Record<
    BillingFeature,
    z.ZodDefault<z.ZodBoolean>
  >,
);
const limits = PLANS.free.limits;
type Limit = keyof typeof limits;
const nullableLimit = z.number().int().nonnegative().nullable();
const limitSchema = z.object(
  Object.fromEntries(Object.keys(limits).map((key) => [key, nullableLimit])) as Record<Limit, typeof nullableLimit>,
);

export const entitlementSchema = z.object({
  plan: z.preprocess((value) => normalizeBillingPlan(value) ?? value, z.enum(billingPlans)),
  status: z.enum(subscriptionStatuses).nullable(),
  features: featureSchema,
  limits: limitSchema,
  trial_ends_at: z.string().nullable(),
  grace: z.boolean(),
  current_period_end: z.string().nullable().default(null),
  paddle_customer_id: z.string().nullable().default(null),
});

export type Entitlements = z.infer<typeof entitlementSchema>;

export async function getEntitlement(supabase: SupabaseClient, verifiedUserId?: string) {
  const userId = verifiedUserId ?? (await supabase.auth.getUser()).data.user?.id;
  if (!userId) {
    return {
      plan: "free" as const, status: null, isPremium: false, currentPeriodEnd: null,
      paddleCustomerId: null, grace: false, features: PLANS.free.features, limits: PLANS.free.limits,
      trial_ends_at: null, current_period_end: null, paddle_customer_id: null,
    };
  }

  const { data, error } = await supabase.rpc("get_entitlements", { p_user_id: userId });
  const entitlement = entitlementSchema.safeParse(data);
  if (error || !entitlement.success) throw new Error("Pretplata nije dostupna.");
  // Paid plan from get_entitlements already treats active + trialing as entitled.
  // Keep an explicit status check so a lagging plan label cannot hide a live sub.
  const isPremium = entitlement.data.plan !== "free"
    || isEntitledPaddleStatus(entitlement.data.status);
  return {
    ...entitlement.data,
    isPremium,
    currentPeriodEnd: entitlement.data.current_period_end,
    paddleCustomerId: entitlement.data.paddle_customer_id,
  };
}
