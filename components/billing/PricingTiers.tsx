"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { CountryCode } from "@paddle/paddle-js";
import { CheckoutButton } from "@/components/billing/CheckoutButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StateLink } from "@/components/ui/RouteStates";
import {
  checkoutCtaEnabled,
  LIST_PRICE_NOTICE,
  listPricePeriodSuffix,
  livePricePeriodSuffix,
  PRICE_SLOT_UNAVAILABLE,
  visibleTierAmount,
} from "@/lib/billing/list-prices";
import { previewPrices } from "@/lib/billing/paddle-browser";
import type { Tier, TierInterval } from "@/lib/billing/tiers";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { secondaryCtaClass } from "@/components/marketing/landing-links";

type BillingPeriod = "monthly" | "yearly";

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

const FREE_FEATURES = sr.billingTiers.free.features;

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
    <div className="flex min-w-0 flex-col gap-8">
      <div className="billing mx-auto flex justify-center">
        <SegmentedControl<BillingPeriod>
          ariaLabel="Period naplate"
          value={period}
          onChange={setPeriod}
          size="lg"
          options={[
            { value: "monthly", label: "Mesečno" },
            { value: "yearly", label: "Godišnje" },
          ]}
        />
      </div>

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
        className="motion-card-list mx-auto grid w-full min-w-0 max-w-[1200px] grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5"
      >
        <h2 id="pricing-tiers-heading" className="sr-only">
          Planovi
        </h2>

        <article
          id="plan-free"
          className="relative flex min-h-0 flex-col gap-4 rounded-2xl border border-border bg-surface px-5 py-6 shadow-[var(--shadow)]"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-ui-lg font-semibold text-text">Free</h3>
          </div>
          <p className="text-ui-sm text-text-2">Za prve recepte, bez kartice.</p>
          <div>
            <p className="flex flex-wrap items-baseline gap-2">
              <span className="text-ui-3xl font-bold leading-none tracking-[-0.03em] tabular-nums text-text">
                0
              </span>
              <span className="text-ui-base text-text-2">/ mes</span>
            </p>
            <p className="mt-2 text-ui-sm text-text-2">Zauvek besplatno. Bez kartice.</p>
          </div>
          <ul className="flex flex-col gap-3 border-t border-border pt-4">
            {FREE_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-ui-sm text-text">
                <span className="ck mt-1 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full bg-surface-3 text-text-2">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-2">
            <Link
              href={guest ? "/register" : "/dashboard"}
              prefetch={false}
              className={cn(secondaryCtaClass, "w-full")}
            >
              {guest ? "Započni besplatno" : "Otvori tablu"}
            </Link>
          </div>
        </article>

        {tiers.map((tier) => {
          const priceId = tier.priceId[interval];
          const formatted = priceId ? prices[priceId] : undefined;
          const featured = Boolean(tier.featured);
          const authNext = `/premium#plan-${tier.name.toLowerCase()}`;
          const canCheckout = checkoutCtaEnabled(priceId);
          const planCta = sr.marketing.landing.selectPlan(tier.name);

          return (
            <article
              key={tier.key}
              id={`plan-${tier.name.toLowerCase()}`}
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
                <h3 className="text-ui-lg font-semibold text-text">{tier.name}</h3>
              </div>

              <p className="text-ui-sm text-text-2">{tier.description}</p>

              <div>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-ui-3xl font-bold leading-none tracking-[-0.03em] tabular-nums text-text">
                    {visibleTierAmount(formatted, tier.key, interval)}
                  </span>
                  <span className="text-ui-base text-text-2">
                    {formatted
                      ? livePricePeriodSuffix(interval)
                      : listPricePeriodSuffix(interval)}
                  </span>
                </p>
                <p className="mt-2 text-ui-sm text-text-2">
                  {period === "yearly"
                    ? "Naplata godišnje. Otkaži kad hoćeš."
                    : "Naplata mesečno. Otkaži kad hoćeš."}
                </p>
              </div>

              <ul className="flex flex-col gap-3 border-t border-border pt-4">
                {tier.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-3 text-ui-sm text-text"
                  >
                    <span
                      className={cn(
                        "ck mt-1 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full",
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
                {guest && requireAuth ? (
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
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
