import type { ReactNode } from "react";
import Link from "next/link";
import { Check, CreditCard, FileText, RotateCcw } from "lucide-react";
import { PlanCompare } from "@/components/billing/PlanCompare";
import { PricingTiers } from "@/components/billing/PricingTiers";
import { primaryCtaClass, secondaryCtaClass } from "@/components/marketing/landing-links";
import { PLANS, planPrice } from "@/components/marketing/PlanCard";
import {
  formatDin,
  LIST_PRICE_NOTICE,
  LIST_PRICE_RSD,
  monthlyEquivalentOfYearly,
  yearlyListPrice,
} from "@/lib/billing/list-prices";
import { tryLoadTiers, type Tier } from "@/lib/billing/tiers";
import { getVisitorCountry } from "@/lib/billing/visitor-country";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

export async function PremiumOffer({
  guest,
  accountNotice,
}: {
  guest?: boolean;
  accountNotice?: ReactNode;
}) {
  const tierResult = tryLoadTiers();

  return (
    <PremiumPage
      guest={guest}
      tiers={"tiers" in tierResult ? tierResult.tiers : null}
      tiersError={"error" in tierResult ? tierResult.error : null}
      country={await getVisitorCountry()}
      accountNotice={accountNotice}
    />
  );
}

function ListPriceFallback({ guest }: { guest?: boolean }) {
  return (
    <div id="plans" className="scroll-mt-24">
      <div
        role="status"
        className="mx-auto mb-6 max-w-2xl rounded-xl border border-border bg-surface-2 px-4 py-3 text-center text-sm text-text-2"
      >
        {LIST_PRICE_NOTICE}
      </div>
      <section
        aria-labelledby="pricing-tiers-heading"
        className="mx-auto grid w-full min-w-0 max-w-[1200px] grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5"
      >
        <h2 id="pricing-tiers-heading" className="sr-only">
          Planovi
        </h2>
        {PLANS.map((plan) => {
          const featured = plan.id === "pro";
          const monthly = plan.id === "free" ? 0 : LIST_PRICE_RSD[plan.id];
          const yearlyMonthly =
            plan.id === "free" ? 0 : monthlyEquivalentOfYearly(plan.id);
          const yearlyTotal = plan.id === "free" ? 0 : yearlyListPrice(plan.id);
          return (
            <article
              key={plan.id}
              id={`plan-${plan.id}`}
              className={cn(
                "relative flex min-h-0 flex-col gap-4 rounded-2xl px-5 py-6",
                featured
                  ? "premium-pro-card scroll-mt-20"
                  : "border border-border bg-surface shadow-[var(--shadow)]",
              )}
            >
              {featured ? (
                <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-accent px-3 py-1 text-ui-xs font-bold uppercase tracking-wide text-text-on-accent shadow-sm">
                  {sr.premium.mostPopular}
                </span>
              ) : null}
              <div className={cn("flex items-start justify-between gap-2", featured && "pt-1")}>
                <h3 className="text-ui-lg font-semibold text-text">{plan.name}</h3>
              </div>
              <p className="text-ui-sm text-text-2">{plan.description}</p>
              <div>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-ui-3xl font-bold leading-none tracking-[-0.03em] tabular-nums text-text">
                    {formatDin(monthly)}
                  </span>
                  <span className="text-ui-base text-text-2">din / mes</span>
                </p>
                <p className="mt-2 text-ui-sm text-text-2">
                  {plan.id === "free"
                    ? "Zauvek besplatno. Bez kartice."
                    : `Godišnje ${formatDin(yearlyMonthly)} din/mes · ${formatDin(yearlyTotal)} din/god`}
                </p>
                <p className="mt-1 text-xs text-text-3">{planPrice(plan, false)}</p>
              </div>
              <ul className="flex flex-col gap-3 border-t border-border pt-4">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-ui-sm text-text">
                    <span
                      className={cn(
                        "mt-1 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full",
                        featured
                          ? "bg-[var(--accent-soft)] text-accent"
                          : "bg-surface-3 text-text-2",
                      )}
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-2">
                <Link
                  href={
                    plan.id === "free"
                      ? guest
                        ? "/register"
                        : "/dashboard"
                      : guest
                        ? `/register?next=${encodeURIComponent(`/premium#plan-${plan.id}`)}`
                        : `/checkout?plan_key=${plan.id}&interval=monthly`
                  }
                  prefetch={false}
                  className={cn(featured ? primaryCtaClass : secondaryCtaClass, "w-full")}
                >
                  {plan.id === "free"
                    ? guest
                      ? "Započni besplatno"
                      : "Otvori tablu"
                    : `Izaberi ${plan.name}`}
                </Link>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}

export default function PremiumPage({
  guest = false,
  tiers,
  tiersError,
  country,
  accountNotice,
}: {
  guest?: boolean;
  tiers: Tier[] | null;
  tiersError?: string | null;
  country?: string;
  accountNotice?: ReactNode;
}) {
  const hasTiers = Boolean(tiers && tiers.length > 0);

  return (
    <div className="flex min-w-0 flex-col gap-10 pb-12">
      <header className="prem-hero mx-auto mt-2 max-w-[820px] text-center">
        <p className="app-eyebrow">{sr.premium.eyebrow}</p>
        <h1 className="text-balance text-text">
          Paket za svaku kuhinju,{" "}
          <span className="landing-gradient-text">od prvog recepta do više lokala.</span>
        </h1>
        <p className="mt-3 text-ui-base text-text-2">
          {sr.premium.heroLead}
        </p>
      </header>

      <div className="trust mx-auto flex max-w-[960px] flex-wrap items-center justify-center gap-7 text-ui-sm text-text-2">
        <span className="inline-flex items-center gap-2">
          <RotateCcw className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustCancel}
        </span>
        <span className="inline-flex items-center gap-2">
          <CreditCard className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustPayments}
        </span>
        <span className="inline-flex items-center gap-2">
          <FileText className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustInvoice}
        </span>
      </div>

      {hasTiers ? (
        <div id="plans" className="scroll-mt-24">
          <PricingTiers
            tiers={tiers!}
            country={country}
            guest={guest}
            requireAuth={guest}
          />
        </div>
      ) : (
        <ListPriceFallback guest={guest} />
      )}

      {tiersError && hasTiers ? (
        <p role="status" className="mx-auto max-w-xl text-center text-sm text-text-2">
          Neke lokalizovane cene trenutno nisu dostupne. Možeš nastaviti sa cenovnikom na koraku plaćanja.
        </p>
      ) : null}

      {accountNotice}

      <PlanCompare />
    </div>
  );
}
