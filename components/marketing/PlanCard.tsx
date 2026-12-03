import type { ReactNode } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import {
  formatDin,
  LIST_PRICE_RSD,
  monthlyEquivalentOfYearly,
  yearlyListPrice,
} from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";
import "./landing-fx.css";
import "@/components/billing/receipt.css";

export type PlanId = "free" | "pro" | "business";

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
  planFromCopy("pro", "Pro", { popular: true }),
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

/** Receipt row: label, dotted leader, value. */
export function ReceiptLine({
  label,
  value,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("receipt-line", className)}>
      <span className="min-w-0">{label}</span>
      <span className="receipt-dots" aria-hidden="true" />
      <span className="shrink-0 tabular-nums">{value}</span>
    </p>
  );
}

function PlanPriceBlock({ plan, yearly }: { plan: Plan; yearly: boolean }) {
  if (plan.id === "free" || plan.priceMonthly <= 0) {
    return (
      <>
        <ReceiptLine label="Međuzbir" value="0 din" />
        <ReceiptLine className="receipt-total" label="Ukupno" value={<>0 <small>din/mes</small></>} />
        <p className="receipt-note">Besplatno zauvek, bez kartice.</p>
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
      {yearly ? (
        <>
          <ReceiptLine
            label="12 × mesečno"
            value={<><span className="sr-only">umesto </span>{formatDin(monthly * 12)} din</>}
          />
          <ReceiptLine label="Popust · 2 meseca" value={<span className="receipt-save">−{formatDin(saving)} din</span>} />
          <ReceiptLine label="Međuzbir" value={`${formatDin(yearlyTotal)} din`} />
        </>
      ) : (
        <ReceiptLine label="Međuzbir" value={`${formatDin(monthly)} din`} />
      )}
      <ReceiptLine
        className="receipt-total"
        label="Ukupno"
        value={<>{formatDin(yearly ? yearlyMonthly : monthly)} <small>din/mes</small></>}
      />
      <p className="receipt-note">
        {yearly
          ? `Naplata godišnje · ${formatDin(yearlyTotal)} din · otkaži kad hoćeš`
          : `Naplata mesečno · ${formatDin(yearlyMonthly)} din/mes uz godišnju`}
      </p>
    </>
  );
}

/** Parent grid for PlanCard: 1 column, then 3 aligned columns (Free / Pro / Business). */
export const planGridClass =
  "grid gap-x-4 gap-y-8 pt-3 md:grid-cols-3 xl:gap-y-0";

/**
 * Pricing card shared by the landing page and /premium, printed as a thermal
 * receipt. On xl screens each card spans four rows of the parent grid
 * (`planGridClass`) as a subgrid, so headers, prices, feature lists and CTAs
 * line up across plans. `price` and `cta` let /premium plug in live Paddle
 * totals and checkout.
 */
export function PlanCard({
  plan,
  yearly = false,
  id,
  price,
  cta,
  popularLabel = "Preporučeno",
}: {
  plan: Plan;
  yearly?: boolean;
  /** Anchor id on the article (e.g. `plan-pro` for /premium#plan-pro). */
  id?: string;
  /** Replaces the default list-price block. */
  price?: ReactNode;
  /** Replaces the default register link. */
  cta?: ReactNode;
  popularLabel?: string;
}) {
  const isPro = plan.id === "pro";
  const titleId = `plan-${plan.id}-title`;
  const order = `TP-${String(plan.priceMonthly).padStart(5, "0")}`;

  return (
    <article
      id={id}
      aria-labelledby={titleId}
      className={cn(
        "receipt relative flex scroll-mt-24 flex-col xl:row-span-4 xl:grid xl:grid-rows-subgrid xl:gap-y-0",
        isPro && "receipt-pro",
      )}
    >
      <header className="px-6 pt-7 text-center">
        <p className="receipt-merchant">TreuPlate</p>
        <p className="receipt-label mt-1">Kuhinja pod kontrolom</p>
        <hr className="receipt-rule" />
        <ReceiptLine className="receipt-label" label="Račun" value={order} />
        <ReceiptLine className="receipt-label" label="Naplata" value={yearly ? "Godišnje" : "Mesečno"} />
        <hr className="receipt-rule" />
        <h3 id={titleId} className="receipt-plan">
          {plan.name}
        </h3>
        <p className="receipt-label mt-1.5 inline-flex items-center gap-1.5">
          <Users className="size-3.5 shrink-0" aria-hidden="true" />
          {plan.users}
        </p>
        {plan.popular ? (
          <p className="receipt-label receipt-popular mt-1.5">*** {popularLabel} ***</p>
        ) : null}
        <p className="mt-2 text-xs text-text-2">{plan.description}</p>
      </header>

      <div className="px-6">
        <hr className="receipt-rule" />
        {price ?? <PlanPriceBlock plan={plan} yearly={yearly} />}
      </div>

      <div className="px-6">
        <hr className="receipt-rule" />
        <p className="receipt-label mb-2.5">{plan.includes}</p>
        <ul className="flex flex-col gap-2 text-xs text-text">
          {plan.features.map((feature) => (
            <li key={feature}>
              <ReceiptLine label={feature} value={<span aria-hidden="true">✓</span>} />
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto px-6 pt-6 pb-8 xl:mt-0 xl:self-end">
        {cta ?? (
          <Link
            href={ctaHref(plan)}
            prefetch={false}
            className={cn(isPro ? primaryCtaClass : secondaryCtaClass, "w-full")}
          >
            {ctaLabel(plan)}
          </Link>
        )}
        <div className="receipt-barcode" aria-hidden="true" />
        <p className="receipt-label mt-1.5 text-center" aria-hidden="true">
          {order}-{yearly ? "GOD" : "MES"}
        </p>
      </div>
    </article>
  );
}

