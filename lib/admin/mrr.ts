import { LIST_PRICE_RSD, yearlyListPrice } from "@/lib/billing/list-prices";
import type { PaidPlan } from "@/supabase/functions/_shared/billing-prices";

/**
 * MRR rules (binding §0.3 #4, §18 Q2 default — needs confirmation for amounts):
 * - only Paddle subscriptions in `active` / `trialing` count;
 * - yearly price IDs contribute yearly list price ÷ 12;
 * - monthly price IDs (or unknown interval) contribute the monthly list price;
 * - manual plans never enter MRR.
 * Live Paddle amounts are not stored in this schema, so list prices are used.
 */
export const PAID_PLAN_KEYS = ["starter", "pro", "team", "business"] as const satisfies readonly PaidPlan[];

export type SubscriptionGroup = {
  plan: string | null;
  price_id: string | null;
  status?: string | null;
  count: number;
};

export type IntervalResolver = (priceId: string | null) => "monthly" | "yearly" | null;

export function isPaidPlan(plan: unknown): plan is PaidPlan {
  return typeof plan === "string" && (PAID_PLAN_KEYS as readonly string[]).includes(plan);
}

export function normalizePlanKey(plan: string | null | undefined): PaidPlan | "free" {
  if (plan === "advanced") return "business";
  return isPaidPlan(plan) ? plan : "free";
}

export function monthlyContribution(plan: PaidPlan, interval: "monthly" | "yearly" | null): number {
  return interval === "yearly" ? yearlyListPrice(plan) / 12 : LIST_PRICE_RSD[plan];
}

export type PlanRow = {
  plan: PaidPlan;
  monthly: number;
  yearly: number;
  manual: number;
  total: number;
  mrr: number;
};

export function summarizeSubscriptions(
  groups: SubscriptionGroup[],
  manual: Partial<Record<string, number>>,
  intervalOf: IntervalResolver,
) {
  const rows: Record<PaidPlan, PlanRow> = Object.fromEntries(
    PAID_PLAN_KEYS.map((plan) => [plan, { plan, monthly: 0, yearly: 0, manual: Number(manual[plan] ?? 0), total: 0, mrr: 0 }]),
  ) as Record<PaidPlan, PlanRow>;
  let failedCount = 0;
  let failedAmount = 0;

  for (const group of groups) {
    const plan = normalizePlanKey(group.plan);
    if (plan === "free") continue;
    const count = Number(group.count) || 0;
    const interval = intervalOf(group.price_id);
    const status = group.status ?? "active";
    if (status === "past_due") {
      failedCount += count;
      failedAmount += count * (interval === "yearly" ? yearlyListPrice(plan) : LIST_PRICE_RSD[plan]);
      continue;
    }
    if (status !== "active" && status !== "trialing") continue;
    if (interval === "yearly") rows[plan].yearly += count;
    else rows[plan].monthly += count;
    rows[plan].mrr += count * monthlyContribution(plan, interval);
  }

  let mrr = 0;
  let paid = 0;
  let manualTotal = 0;
  for (const plan of PAID_PLAN_KEYS) {
    const row = rows[plan];
    row.mrr = Math.round(row.mrr);
    row.total = row.monthly + row.yearly + row.manual;
    mrr += row.mrr;
    paid += row.monthly + row.yearly;
    manualTotal += row.manual;
  }
  return { rows: PAID_PLAN_KEYS.map((plan) => rows[plan]), mrr, paid, manual: manualTotal, failedCount, failedAmount };
}

/** Month-over-month change in percent, or null when the base is zero. */
export function percentChange(current: number, base: number): number | null {
  if (!Number.isFinite(base) || base <= 0) return null;
  return ((current - base) / base) * 100;
}
