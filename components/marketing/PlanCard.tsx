import Link from "next/link";
import { Check } from "lucide-react";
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

export function planPrice(
  plan: Pick<Plan, "id" | "name" | "priceMonthly">,
  yearly = false,
): string {
  if (plan.id === "free" || plan.priceMonthly <= 0) {
    return "0 din/mes";
  }

  const key = plan.id as keyof typeof LIST_PRICE_RSD;
  const monthly = yearly ? monthlyEquivalentOfYearly(key) : plan.priceMonthly;
  if (!yearly) {
    return `${formatDin(monthly)} din/mes`;
  }

  return `${formatDin(monthly)} din/mes · ${formatDin(yearlyListPrice(key))} din godišnje · 2 meseca gratis`;
}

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
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {label}
      {novo ? <Badge variant="accent">Novo</Badge> : null}
    </span>
  );
}

export function PlanCard({
  plan,
  yearly = false,
  compact = false,
}: {
  plan: Plan;
  yearly?: boolean;
  compact?: boolean;
}) {
  const isPro = plan.id === "pro";
  const price = planPrice(plan, yearly);
  const [amount, ...rest] = price.split(" ");
  const suffix = rest.join(" ");
  const features = featuresForSurface(plan.features, compact ? "landing" : "premium");

  return (
    <article
      className={cn(
        "relative flex h-full flex-col rounded-2xl border border-border bg-surface p-5 shadow-[var(--shadow)]",
        isPro && "premium-pro-card border-transparent",
      )}
    >
      {plan.popular ? (
        <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-accent-ink shadow-sm">
          Preporučeno
        </span>
      ) : null}

      <div className={cn("mb-1 flex items-start justify-between gap-2", plan.popular && "pt-1")}>
        <h3 className="text-xl font-semibold tracking-tight text-text">{plan.name}</h3>
        {plan.popular ? <Badge variant="accent">Pro</Badge> : null}
      </div>

      <p className="mb-1 text-sm text-text-2">{plan.users}</p>
      <p className="mb-4 text-sm text-text-2">{plan.description}</p>

      <div className="mb-1 text-3xl font-semibold tabular-nums tracking-tight text-text">
        {amount}
      </div>
      <p className="mb-6 min-h-[2.5rem] text-sm text-text-2">{suffix || "\u00a0"}</p>

      <p className="mb-3 text-sm font-medium text-text">{plan.includes}</p>
      <ul className="mb-6 flex flex-col gap-2.5 text-sm text-text">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <span
              className={cn(
                "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                isPro ? "bg-[var(--accent-soft)] text-accent" : "bg-surface-3 text-text-2",
              )}
            >
              <Check className="size-3" aria-hidden="true" />
            </span>
            <PlanFeatureLabel feature={feature} />
          </li>
        ))}
      </ul>

      <div className="mt-auto">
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
      </div>
    </article>
  );
}
