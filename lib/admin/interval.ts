import "server-only";
import { priceIdFor, trialPriceIdFor, planFromPriceId } from "@/lib/billing/plans";
import { PAID_PLAN_KEYS, type IntervalResolver } from "@/lib/admin/mrr";

/**
 * Billing interval from `subscriptions.price_id` (there is no billing_interval
 * column). Uses the same env price IDs as checkout. Unknown → null (monthly).
 */
export const intervalFromPriceId: IntervalResolver = (priceId) => {
  if (!priceId || !planFromPriceId(priceId)) return null;
  for (const plan of PAID_PLAN_KEYS) {
    if (priceIdFor(plan, "yearly") === priceId || trialPriceIdFor(plan, "yearly") === priceId) return "yearly";
    if (priceIdFor(plan, "monthly") === priceId || trialPriceIdFor(plan, "monthly") === priceId) return "monthly";
  }
  const legacyYearly = [process.env.PADDLE_PRICE_ADVANCED_YEARLY_ID, process.env.NEXT_PUBLIC_PADDLE_PRICE_YEARLY]
    .map((v) => v?.trim())
    .filter(Boolean);
  return legacyYearly.includes(priceId) ? "yearly" : "monthly";
};
