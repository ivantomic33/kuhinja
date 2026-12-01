import { AccountPremium } from "@/components/billing/AccountPremium";
import { loadBillingSummary } from "@/lib/billing/summary-server";
import { tryLoadTiers } from "@/lib/billing/tiers";
import { requirePageRole } from "@/lib/workspace/server";
import "@/components/settings/settings.css";

export const metadata = { title: "Paketi i cene za restorane" };

/** Premium (§9.11): one page for every plan; yearly toggle only when Paddle yearly prices exist (D20). */
export default async function AccountPricingPage() {
  await requirePageRole("chef");
  const summary = await loadBillingSummary();
  const tiers = tryLoadTiers();
  const hasYearly = "tiers" in tiers && tiers.tiers.every((tier) => Boolean(tier.priceId.year));
  return <AccountPremium summary={summary} hasYearly={hasYearly} />;
}
