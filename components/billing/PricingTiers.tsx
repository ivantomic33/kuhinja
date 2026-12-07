"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckoutButton } from "@/components/billing/CheckoutButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StateLink } from "@/components/ui/RouteStates";
import {
  checkoutCtaEnabled,
  LIST_PRICE_NOTICE,
  LIST_PRICE_RSD,
  PRICE_SLOT_UNAVAILABLE,
} from "@/lib/billing/list-prices";
import type { Tier, TierInterval } from "@/lib/billing/tiers";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { secondaryCtaClass } from "@/components/marketing/landing-links";
import { PlanCard, planGridClass, PLANS, type Plan } from "@/components/marketing/PlanCard";

export type BillingPeriod = "monthly" | "yearly";

type PricingTiersProps = {
  tiers: Tier[];
  /** When true, Subscribe sends guests to register/login first. */
  requireAuth?: boolean;
  guest?: boolean;
};

function intervalFromPeriod(period: BillingPeriod): TierInterval {
  return period === "yearly" ? "year" : "month";
}

const FREE_PLAN = PLANS.find((plan) => plan.id === "free")!;

export function PricingTiers({
  tiers,
  requireAuth = false,
  guest = false,
}: PricingTiersProps) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const interval = intervalFromPeriod(period);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PlanPeriodToggle period={period} onChange={setPeriod} />

      <p className="mx-auto max-w-2xl text-center text-sm text-text-2">{LIST_PRICE_NOTICE}</p>

      <section
        aria-labelledby="pricing-tiers-heading"
        className={cn("motion-card-list mx-auto w-full min-w-0 max-w-[1320px]", planGridClass)}
      >
        <h2 id="pricing-tiers-heading" className="sr-only">
          Planovi
        </h2>

        <PlanCard
          id="plan-free"
          plan={FREE_PLAN}
          cta={
            <Link
              href={guest ? "/register" : "/dashboard"}
              prefetch={false}
              className={cn(secondaryCtaClass, "w-full")}
            >
              {guest ? "Započni besplatno" : "Otvori tablu"}
            </Link>
          }
        />

        {tiers.map((tier) => {
          const priceId = tier.priceId[interval];
          const featured = Boolean(tier.featured);
          const authNext = `/premium#plan-${tier.name.toLowerCase()}`;
          const canCheckout = checkoutCtaEnabled(priceId);
          const planCta = sr.marketing.landing.selectPlan(tier.name);
          const base = PLANS.find((plan) => plan.id === tier.key);
          const plan: Plan = {
            id: tier.key,
            name: tier.name,
            description: tier.description,
            users: base?.users ?? "",
            includes: base?.includes ?? "",
            priceMonthly: LIST_PRICE_RSD[tier.key],
            features: tier.features,
            popular: featured,
          };

          return (
            <PlanCard
              key={tier.key}
              id={`plan-${tier.name.toLowerCase()}`}
              plan={plan}
              yearly={period === "yearly"}
              popularLabel={sr.premium.mostPopular}
              cta={
                guest && requireAuth ? (
                  <StateLink
                    href={`/register?next=${encodeURIComponent(authNext)}`}
                    prefetch={false}
                    fullWidth
                    variant={featured ? undefined : "secondary"}
                  >
                    {planCta}
                  </StateLink>
                ) : (
                  <div className="flex flex-col gap-1">
                    <CheckoutButton
                      planKey={tier.key}
                      priceTier={period}
                      variant={featured ? "primary" : "secondary"}
                      disabled={!canCheckout}
                    >
                      {planCta}
                    </CheckoutButton>
                    {!canCheckout ? (
                      <p className="text-center text-sm text-text-2">
                        {PRICE_SLOT_UNAVAILABLE}
                      </p>
                    ) : null}
                  </div>
                )
              }
            />
          );
        })}
      </section>
    </div>
  );
}

/** Mesečno / Godišnje switch with the yearly saving called out. */
export function PlanPeriodToggle({
  period,
  onChange,
}: {
  period: BillingPeriod;
  onChange: (period: BillingPeriod) => void;
}) {
  return (
    <div className="billing mx-auto flex flex-col items-center gap-2">
      <SegmentedControl<BillingPeriod>
        ariaLabel="Period naplate"
        value={period}
        onChange={onChange}
        size="lg"
        options={[
          { value: "monthly", label: "Mesečno" },
          { value: "yearly", label: "Godišnje", badge: "−17%" },
        ]}
      />
      <p className="text-sm text-text-2">
        Uz godišnju naplatu dobijaš <span className="font-semibold text-success">2 meseca gratis</span>.
      </p>
    </div>
  );
}
