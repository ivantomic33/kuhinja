"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CountryCode } from "@paddle/paddle-js";
import { CheckoutButton } from "@/components/billing/CheckoutButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StateLink } from "@/components/ui/RouteStates";
import {
  checkoutCtaEnabled,
  LIST_PRICE_NOTICE,
  LIST_PRICE_RSD,
  livePricePeriodSuffix,
  PRICE_SLOT_UNAVAILABLE,
} from "@/lib/billing/list-prices";
import { previewPrices } from "@/lib/billing/paddle-browser";
import type { Tier, TierInterval } from "@/lib/billing/tiers";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { secondaryCtaClass } from "@/components/marketing/landing-links";
import { PlanCard, planGridClass, PLANS, type Plan } from "@/components/marketing/PlanCard";

export type BillingPeriod = "monthly" | "yearly";

type PricingTiersProps = {
  tiers: Tier[];
  /** ISO-3166 alpha-2 from the edge. Omit when unknown — Paddle auto-detects. */
  country?: string;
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
  country,
  requireAuth = false,
  guest = false,
}: PricingTiersProps) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const interval = intervalFromPeriod(period);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [previewState, setPreviewState] = useState<"pending" | "ready" | "failed">("pending");

  const priceIds = useMemo(
    () =>
      tiers
        .flatMap((tier) => [tier.priceId.month, tier.priceId.year])
        .filter((priceId) => Boolean(priceId)),
    [tiers],
  );

  const loadPrices = useCallback(async () => {
    setPreviewState("pending");
    if (priceIds.length === 0) {
      setPrices({});
      setPreviewState("ready");
      return;
    }
    try {
      const params = {
        items: priceIds.map((priceId) => ({ priceId, quantity: 1 })),
        ...(country
          ? { address: { countryCode: country as CountryCode } }
          : {}),
      };
      const result = await previewPrices(params);
      const next: Record<string, string> = {};
      for (const line of result.data.details.lineItems) {
        // Display only Paddle's formatted totals — no local math or re-format.
        next[line.price.id] = line.formattedTotals.total;
      }
      setPrices(next);
      setPreviewState("ready");
    } catch {
      setPrices({});
      setPreviewState("failed");
    }
  }, [country, priceIds]);

  useEffect(() => {
    void loadPrices();
  }, [loadPrices]);

  const showListNotice =
    previewState === "failed" ||
    (previewState === "ready" &&
      tiers.some((tier) => {
        const priceId = tier.priceId[interval];
        return checkoutCtaEnabled(priceId) && !prices[priceId];
      }));

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PlanPeriodToggle period={period} onChange={setPeriod} />

      {showListNotice ? (
        <div
          role="status"
          className="mx-auto max-w-2xl rounded-xl border border-border bg-surface-2 px-4 py-3 text-center text-sm text-text-2"
        >
          {LIST_PRICE_NOTICE}
        </div>
      ) : null}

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
          const formatted = priceId ? prices[priceId] : undefined;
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
              price={
                formatted ? (
                  <LivePrice
                    amount={formatted}
                    suffix={livePricePeriodSuffix(interval)}
                    yearly={period === "yearly"}
                  />
                ) : undefined
              }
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

/** Paddle's formatted total (tax included for the visitor's country), shown as-is. */
function LivePrice({
  amount,
  suffix,
  yearly,
}: {
  amount: string;
  suffix: string;
  yearly: boolean;
}) {
  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-3xl font-semibold tabular-nums tracking-tight text-text xl:text-2xl 2xl:text-3xl">
          {amount}
        </span>
        <span className="text-sm text-text-2">{suffix}</span>
      </p>
      <p className="mt-2 text-xs text-text-2">
        {yearly ? "Naplata godišnje, sa porezom." : "Naplata mesečno, sa porezom."} Otkaži kad hoćeš.
      </p>
    </>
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
