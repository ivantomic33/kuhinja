import type { PaidPlan } from "@/supabase/functions/_shared/billing-prices";

/** Display-only RSD list prices. Checkout always uses the server's Paddle catalog. */
export const LIST_PRICE_RSD = { starter: 990, pro: 1990, team: 3990, business: 5990 } as const satisfies Record<PaidPlan, number>;

export type ListPriceInterval = "month" | "year" | "monthly" | "yearly";

export const LIST_PRICE_NOTICE =
  "Prikazujemo cene iz cenovnika. Tačan iznos sa porezom za tvoju zemlju vidiš na koraku plaćanja.";

export const PRICE_SLOT_UNAVAILABLE = "Izabrana cena trenutno nije dostupna.";

export function yearlyListPrice(plan: PaidPlan): number {
  return LIST_PRICE_RSD[plan] * 10;
}

export function monthlyEquivalentOfYearly(plan: PaidPlan): number {
  return Math.round(yearlyListPrice(plan) / 12);
}

const dinFormat = new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 0 });

export function formatDin(amount: number): string {
  return dinFormat.format(amount);
}

function isYearly(interval: ListPriceInterval): boolean {
  return interval === "year" || interval === "yearly";
}

export function listPriceRsd(plan: PaidPlan, interval: ListPriceInterval): number {
  return isYearly(interval) ? yearlyListPrice(plan) : LIST_PRICE_RSD[plan];
}

/** Main amount on a tier card: live Paddle total, otherwise the RSD list price. */
export function visibleTierAmount(
  paddleFormatted: string | undefined,
  plan: PaidPlan,
  interval: ListPriceInterval,
): string {
  return paddleFormatted || formatDin(listPriceRsd(plan, interval));
}

export function listPricePeriodSuffix(interval: ListPriceInterval): string {
  return isYearly(interval) ? "din / god" : "din / mes";
}

export function livePricePeriodSuffix(interval: ListPriceInterval): string {
  return isYearly(interval) ? "/ god" : "/ mes";
}

/** Checkout stays enabled whenever this plan/interval has a configured Paddle price ID. */
export function checkoutCtaEnabled(priceId: string | undefined | null): boolean {
  return Boolean(priceId);
}
