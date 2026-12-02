import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  formatDin,
  LIST_PRICE_RSD,
  monthlyEquivalentOfYearly,
  yearlyListPrice,
} from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";

export type PlanId = "free" | "starter" | "pro" | "team" | "business";

export type Plan = {
  id: PlanId;
  name: string;
  description: string;
  users: string;
  includes: string;
  priceMonthly: number;
  features: string[];
  popular?: boolean;
};

export const LANDING_FEATURE_LIMIT = sr.billingTiers.landingFeatureCount;

export function featuresForSurface(
  features: readonly string[],
  surface: "landing" | "premium",
): string[] {
  return surface === "landing"
    ? features.slice(0, LANDING_FEATURE_LIMIT)
    : [...features];
}

function planFromCopy(
  id: PlanId,
  name: string,
  extra?: Pick<Plan, "popular">,
): Plan {
  const copy = sr.billingTiers[id];
  return {
    id,
    name,
    description: copy.description,
    users: copy.users,
    includes: copy.includes,
    priceMonthly: id === "free" ? 0 : LIST_PRICE_RSD[id],
    features: [...copy.features],
    ...extra,
  };
}

export const PLANS: Plan[] = [
  planFromCopy("free", "Free"),
  planFromCopy("starter", "Starter"),
  planFromCopy("pro", "Pro", { popular: true }),
  planFromCopy("team", "Team"),
  planFromCopy("business", "Business"),
];

function ctaHref(plan: Plan): string {
  if (plan.id === "free") return "/register";
  return `/register?next=${encodeURIComponent(`/premium#plan-${plan.id}`)}`;
}

function ctaLabel(plan: Plan): string {
  if (plan.id === "free") return "Započni besplatno";
  return `Izaberi ${plan.name}`;
}

export function PlanFeatureLabel({ feature }: { feature: string }) {
  const novo = feature.endsWith(" [Novo]");
  const label = novo ? feature.slice(0, -" [Novo]".length) : feature;
  return (
    <span className="min-w-0">
      {label}
      {novo ? (
        <Badge variant="accent" className="ml-1.5 h-5 px-2 align-[1px] text-[11px]">
          Novo
        </Badge>
      ) : null}
    </span>
  );
}

function PlanPriceBlock({ plan, yearly }: { plan: Plan; yearly: boolean }) {
  if (plan.id === "free" || plan.priceMonthly <= 0) {
    return (
      <>
        <p className="flex items-baseline gap-1.5">
          <span className="text-4xl font-semibold tabular-nums tracking-tight text-text xl:text-3xl 2xl:text-4xl">0</span>
          <span className="text-sm text-text-2">din/mes</span>
        </p>
        <p className="mt-2 text-xs text-text-2">Besplatno zauvek, bez kartice.</p>
      </>
    );
  }

  const key = plan.id as keyof typeof LIST_PRICE_RSD;
  const monthly = LIST_PRICE_RSD[key];
  const yearlyMonthly = monthlyEquivalentOfYearly(key);
  const yearlyTotal = yearlyListPrice(key);
  const saving = monthly * 12 - yearlyTotal;

  return (
    <>
      <p className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-4xl font-semibold tabular-nums tracking-tight text-text xl:text-3xl 2xl:text-4xl">
          {formatDin(yearly ? yearlyMonthly : monthly)}
        </span>
        <span className="text-sm text-text-2">din/mes</span>
      </p>
      {yearly ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-2">
          <span className="tabular-nums">
            <s className="text-text-3">
              <span className="sr-only">umesto </span>
              {formatDin(monthly * 12)}
            </s>{" "}
            {formatDin(yearlyTotal)} din godišnje
          </span>
          <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 font-semibold tabular-nums text-success">
            Uštedi {formatDin(saving)} din
          </span>
        </p>
      ) : (
        <p className="mt-2 text-xs text-text-2">
          <span className="tabular-nums">{formatDin(yearlyMonthly)} din/mes</span> uz godišnju naplatu
        </p>
      )}
    </>
  );
}

/** Parent grid for PlanCard: 1/2/3 columns, then 5 aligned columns on xl. */
export const planGridClass =
  "grid gap-x-4 gap-y-8 pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 xl:gap-y-0";

/**
 * Pricing card shared by the landing page and /premium. On xl screens each
 * card spans four rows of the parent grid (`planGridClass`) as a subgrid, so
 * headers, prices, feature lists and CTAs line up across all five plans.
 * `price` and `cta` let /premium plug in live Paddle totals and checkout.
 */
export function PlanCard({
  plan,
  yearly = false,
  compact = false,
  id,
  price,
  cta,
  popularLabel = "Preporučeno",
}: {
  plan: Plan;
  yearly?: boolean;
  compact?: boolean;
  /** Anchor id on the article (e.g. `plan-pro` for /premium#plan-pro). */
  id?: string;
  /** Replaces the default list-price block. */
  price?: ReactNode;
  /** Replaces the default register link. */
  cta?: ReactNode;
  popularLabel?: string;
}) {
  const isPro = plan.id === "pro";
  const features = featuresForSurface(plan.features, compact ? "landing" : "premium");
  const titleId = `plan-${plan.id}-title`;

  return (
    <article
      id={id}
      aria-labelledby={titleId}
      className={cn(
        "relative flex scroll-mt-24 flex-col rounded-2xl border border-border bg-surface shadow-[var(--shadow)] xl:row-span-4 xl:grid xl:grid-rows-subgrid xl:gap-y-0",
        isPro && "premium-pro-card border-transparent",
      )}
    >
      {plan.popular ? (
        <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-accent-ink shadow-sm">
          {popularLabel}
        </span>
      ) : null}

      <header className="px-5 pt-6">
        <h3 id={titleId} className="text-xl font-semibold tracking-tight text-text">
          {plan.name}
        </h3>
        <p
          className={cn(
            "mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium",
            isPro ? "text-accent" : "text-text-2",
          )}
        >
          <Users className="size-3.5 shrink-0" aria-hidden="true" />
          {plan.users}
        </p>
        <p className="mt-2 text-sm text-text-2">{plan.description}</p>
      </header>

      <div
        className={cn(
          "mx-5 mt-5 rounded-xl border px-4 py-4",
          isPro
            ? "border-[var(--accent-line)] bg-[var(--accent-soft-faint)]"
            : "border-border bg-background/40",
        )}
      >
        {price ?? <PlanPriceBlock plan={plan} yearly={yearly} />}
      </div>

      <div className="px-5 pt-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-2">{plan.includes}</p>
        <ul className="flex flex-col gap-2.5 text-sm text-text">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <span
                className={cn(
                  "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                  isPro ? "bg-[var(--accent-soft-strong)] text-accent" : "bg-surface-3 text-text-2",
                )}
              >
                <Check className="size-3" aria-hidden="true" />
              </span>
              <PlanFeatureLabel feature={feature} />
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto px-5 pt-6 pb-5 xl:mt-0 xl:self-end">
        {cta ?? (
          <Link
            href={ctaHref(plan)}
            prefetch={false}
            className={cn(
              isPro ? primaryCtaClass : secondaryCtaClass,
              "w-full",
            )}
          >
            {ctaLabel(plan)}
          </Link>
        )}
      </div>
    </article>
  );
}
