import { z } from "zod";
import { checkoutHref } from "@/lib/billing/checkout-href";
import { normalizeBillingPlan } from "@/supabase/functions/_shared/entitlements";
import { billingIntervals, paidPlans } from "@/supabase/functions/_shared/billing-prices";

export const checkoutIntent = z.object({
  plan_key: z.preprocess((value) => normalizeBillingPlan(value) ?? value, z.enum(paidPlans)),
  interval: z.enum(billingIntervals),
});

export { checkoutHref };

export function checkoutReturnPath(value: unknown) {
  const match = typeof value === "string" && /^\/checkout\?plan_key=([a-z]+)&interval=([a-z]+)$/.exec(value);
  const parsed = match && checkoutIntent.safeParse({ plan_key: match[1], interval: match[2] });
  return parsed && parsed.success ? checkoutHref(parsed.data.plan_key, parsed.data.interval) : undefined;
}
