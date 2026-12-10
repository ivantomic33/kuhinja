import type { BillingInterval, PaidPlan } from "@/supabase/functions/_shared/billing-prices";

// Kept free of zod so marketing client components can import it without the validator.
export function checkoutHref(plan: PaidPlan, interval: BillingInterval) {
  return `/checkout?plan_key=${plan}&interval=${interval}`;
}
