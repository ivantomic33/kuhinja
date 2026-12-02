"use client";

import { useState } from "react";
import Link from "next/link";
import { PlanPeriodToggle, type BillingPeriod } from "@/components/billing/PricingTiers";
import { primaryCtaClass, secondaryCtaClass } from "@/components/marketing/landing-links";
import { PlanCard, planGridClass, PLANS, type Plan } from "@/components/marketing/PlanCard";
import { LIST_PRICE_NOTICE } from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

function ctaHref(plan: Plan, guest: boolean, period: BillingPeriod): string {
  if (plan.id === "free") return guest ? "/register" : "/dashboard";
  if (guest) return `/register?next=${encodeURIComponent(`/premium#plan-${plan.id}`)}`;
  return `/checkout?plan_key=${plan.id}&interval=${period}`;
}

function ctaLabel(plan: Plan, guest: boolean): string {
  if (plan.id === "free") return guest ? "Započni besplatno" : "Otvori tablu";
  return sr.marketing.landing.selectPlan(plan.name);
}

/** /premium plans from the RSD list prices, used when Paddle tiers are not configured. */
export function ListPricePlans({ guest = false }: { guest?: boolean }) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");

  return (
    <div id="plans" className="flex min-w-0 scroll-mt-24 flex-col gap-6">
      <PlanPeriodToggle period={period} onChange={setPeriod} />
      <div
        role="status"
        className="mx-auto max-w-2xl rounded-xl border border-border bg-surface-2 px-4 py-3 text-center text-sm text-text-2"
      >
        {LIST_PRICE_NOTICE}
      </div>
      <section
        aria-labelledby="pricing-tiers-heading"
        className={cn("mx-auto w-full min-w-0 max-w-[1320px]", planGridClass)}
      >
        <h2 id="pricing-tiers-heading" className="sr-only">
          Planovi
        </h2>
        {PLANS.map((plan) => (
          <PlanCard
            key={plan.id}
            id={`plan-${plan.id}`}
            plan={plan}
            yearly={period === "yearly"}
            popularLabel={sr.premium.mostPopular}
            cta={
              <Link
                href={ctaHref(plan, guest, period)}
                prefetch={false}
                className={cn(plan.popular ? primaryCtaClass : secondaryCtaClass, "w-full")}
              >
                {ctaLabel(plan, guest)}
              </Link>
            }
          />
        ))}
      </section>
    </div>
  );
}
