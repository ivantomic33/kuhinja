import { normalizeBillingPlan, type PlanKey } from "./entitlements.ts";

export type PaidPlan = Exclude<PlanKey, "free">;
export type BillingInterval = "monthly" | "yearly";
export const paidPlans = ["starter", "pro", "team", "business"] as const;
export const billingIntervals = ["monthly", "yearly"] as const;
type ReadEnv = (key: string) => string | undefined;

function priceEnvKeys(plan: PaidPlan, interval: BillingInterval, trial: boolean): string[] {
  if (trial && plan !== "starter" && plan !== "pro") return [];
  const suffix = `${interval.toUpperCase()}${trial ? "_TRIAL" : ""}_ID`;
  return [
    ...(plan === "pro" && !trial ? [`NEXT_PUBLIC_PADDLE_PRICE_${interval.toUpperCase()}`] : []),
    `PADDLE_PRICE_${plan.toUpperCase()}_${suffix}`,
    // Legacy env aliases remain readable for existing subscriptions.
    ...(plan === "business" && !trial ? [`PADDLE_PRICE_ADVANCED_${suffix}`] : []),
  ];
}

export function configuredPrice(
  readEnv: ReadEnv,
  inputPlan: PaidPlan,
  interval: BillingInterval,
  trial = false,
) {
  const plan = normalizeBillingPlan(inputPlan);
  if (!plan || plan === "free") return undefined;
  const value = priceEnvKeys(plan, interval, trial).map((key) => readEnv(key)?.trim()).find(Boolean);
  return value && /^pri_[a-z\d]{26}$/.test(value) ? value : undefined;
}

/** Recognize every configured alias, even when checkout prefers a newer price. */
export function planForPrice(readEnv: ReadEnv, priceId: string): PaidPlan | null {
  if (!/^pri_[a-z\d]{26}$/.test(priceId)) return null;
  const matches = paidPlans.filter((plan) => billingIntervals.some((interval) =>
    [false, true].some((trial) =>
      priceEnvKeys(plan, interval, trial).some((key) => readEnv(key)?.trim() === priceId),
    ),
  ));
  return matches.length === 1 ? matches[0] : null;
}
