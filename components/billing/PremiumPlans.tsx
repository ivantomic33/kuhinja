"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Users } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { formatDin } from "@/lib/billing/list-prices";
import { premiumPageSr as P } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

export type PremiumPlanCard = {
  id: string;
  name: string;
  description: string;
  /** Seat line ("Do 10 korisnika"). */
  users: string;
  /** First feature bullets for the card (landing count). */
  features: string[];
  /** Monthly list price (RSD); null for Free. */
  monthly: number | null;
  /** "current" | "upgrade" | "downgrade" relative to the viewer's plan. */
  relation: "current" | "upgrade" | "downgrade";
  recommended: boolean;
  /** Free → Pro with the 14-day trial still available. */
  trial: boolean;
};

/**
 * "Paketi" (§9.11): Mesečno / Godišnje toggle (only when Paddle yearly
 * prices exist — D20) and three cards (Free / Pro / Business) from LIST_PRICE_RSD. Free upgrades go to
 * the existing /checkout; paid plan changes use /premium/upravljanje.
 */
export function PremiumPlans({
  plans,
  hasYearly,
  paid,
  canManage,
}: {
  plans: PremiumPlanCard[];
  hasYearly: boolean;
  paid: boolean;
  canManage: boolean;
}) {
  const [yearly, setYearly] = useState(false);
  const interval = yearly && hasYearly ? "yearly" : "monthly";

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="prem-plans-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="prem-plans-title" className="st-card-title">{P.plansTitle}</h2>
        {hasYearly ? (
          <div className="tp-fchips flex gap-1.5" role="group" aria-label={P.plansTitle}>
            <button type="button" className="tp-fc focus-ring" aria-pressed={!yearly} onClick={() => setYearly(false)}>{P.monthly}</button>
            <button type="button" className="tp-fc focus-ring" aria-pressed={yearly} onClick={() => setYearly(true)}>{P.yearly}</button>
          </div>
        ) : null}
      </div>
      {!canManage ? <p className="text-ui-sm text-text-2">{P.chefHint}</p> : null}
      <div className="prem-cards">
        {plans.map((plan) => {
          const amount = plan.monthly === null ? 0 : interval === "yearly" ? plan.monthly * 10 : plan.monthly;
          const label = plan.relation === "current"
            ? P.current
            : plan.trial
              ? P.tryPro
              : plan.relation === "upgrade"
                ? P.upgrade(plan.name)
                : P.downgrade(plan.name);
          const href = !paid && plan.monthly !== null
            ? `/checkout?plan_key=${plan.id}&interval=${interval}`
            : "/premium/upravljanje";
          const disabled = plan.relation === "current" || !canManage || (!paid && plan.monthly === null);
          return (
            <article key={plan.id} className={cn("tp-card prem-card", plan.recommended && "is-recommended", plan.relation === "current" && "is-current")}>
              <div className="prem-card-h">
                <h3>{plan.name}</h3>
                {plan.relation === "current" ? <StatusChip>{P.yourPlan}</StatusChip> : plan.recommended ? <StatusChip>{P.recommended}</StatusChip> : null}
              </div>
              <div>
                <p className="prem-card-price">
                  <b className="tabular-nums">{formatDin(amount)}</b>{" "}
                  <span>{interval === "yearly" && plan.monthly !== null ? P.perYear : P.perMonthShort}</span>
                </p>
                <small className="prem-card-sub">
                  {plan.monthly === null ? P.subFree : interval === "yearly" ? P.subPaidYearly : P.subPaid}
                </small>
              </div>
              <p className="prem-card-users"><Users className="size-4" aria-hidden="true" />{plan.users}</p>
              <ul className="prem-card-feats" aria-label={plan.description}>
                {plan.features.map((feature) => (
                  <li key={feature}><Check className="size-3.5" aria-hidden="true" />{feature}</li>
                ))}
              </ul>
              {disabled ? (
                <button type="button" disabled className="prem-card-btn" aria-disabled="true">{label}</button>
              ) : (
                <Link href={href} prefetch={false} className={cn("prem-card-btn focus-ring", plan.relation === "upgrade" && plan.recommended && "is-primary")}>
                  {label}
                </Link>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
