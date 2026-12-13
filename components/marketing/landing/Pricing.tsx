"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Minus, Users } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  formatDin,
  LIST_PRICE_RSD,
  monthlyEquivalentOfYearly,
  yearlyListPrice,
} from "@/lib/billing/list-prices";
import * as sr from "@/lib/i18n/sr";
import {
  BUSINESS_MAX_MEMBERS,
  FREE_MAX_INGREDIENTS,
  FREE_MAX_MEMBERS,
  FREE_MAX_RECIPES,
  FREE_MAX_STOCK_ITEMS,
  PRO_MAX_MEMBERS,
} from "@/lib/plan/entitlements";
import { cn } from "@/lib/utils/cn";
import { LandingPilot } from "../LandingPilot";
import { textLinkClass } from "../landing-links";
import { ctaHref, ctaLabel, PLANS, type Plan } from "../PlanCard";
import { SectionHeading } from "./SectionHeading";

type Cell = string | boolean;

function PlanPrice({ plan, yearly }: { plan: Plan; yearly: boolean }) {
  const copy = sr.marketing.home;
  if (plan.id === "free") {
    return (
      <>
        <p className="flex items-baseline gap-1.5">
          <span className="text-4xl font-semibold tracking-tight text-text">0</span>
          <span className="text-sm text-text-2">{copy.perMonth}</span>
        </p>
        <p className="mt-1.5 text-xs text-text-2">{copy.freeForever}</p>
      </>
    );
  }
  const key = plan.id;
  const price = yearly ? monthlyEquivalentOfYearly(key) : LIST_PRICE_RSD[key];
  return (
    <>
      <p className="flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight tabular-nums text-text">{formatDin(price)}</span>
        <span className="text-sm text-text-2">{copy.perMonth}</span>
      </p>
      <p className="mt-1.5 text-xs text-text-2">
        {yearly ? copy.billedYearly(formatDin(yearlyListPrice(key))) : copy.billedMonthly}
      </p>
    </>
  );
}

function CellValue({ value }: { value: Cell }) {
  if (value === true) return <Check size={16} className="mx-auto text-accent" aria-label="Da" />;
  if (value === false) return <Minus size={16} className="mx-auto text-text-2/60" aria-label="Ne" />;
  return <span className="tabular-nums">{value}</span>;
}

export function Pricing() {
  const copy = sr.marketing.home;
  const landing = sr.marketing.landing;
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const yearly = period === "yearly";
  const r = copy.compareRows;

  // Same limits as lib/plan/entitlements.ts and the plan cards on /premium.
  const rows: [string, Cell, Cell, Cell][] = [
    [r.users, String(FREE_MAX_MEMBERS), String(PRO_MAX_MEMBERS), String(BUSINESS_MAX_MEMBERS)],
    [r.recipes, `${FREE_MAX_RECIPES} / ${FREE_MAX_INGREDIENTS}`, r.unlimited, r.unlimited],
    [r.stock, String(FREE_MAX_STOCK_ITEMS), r.unlimited, r.unlimited],
    [r.reviews, false, true, true],
    [r.schedule, false, true, true],
    [r.roles, false, false, true],
    [r.venues, false, false, true],
  ];

  return (
    <section id="paketi" aria-labelledby="pricing-title" className="scroll-mt-24">
      <div id="cenovnik" className="flex scroll-mt-24 flex-col items-center gap-8">
        <SectionHeading id="pricing-title" eyebrow={copy.pricingEyebrow} title={copy.pricingTitle} subtitle={copy.pricingSubtitle} />
        <div className="flex flex-col items-center gap-2">
          <SegmentedControl
            ariaLabel="Period naplate"
            className="[&_button]:min-h-11! [&_button]:min-w-11!"
            value={period}
            onChange={setPeriod}
            options={[
              { value: "monthly", label: landing.monthly },
              { value: "yearly", label: landing.yearly, badge: "−17%" },
            ]}
          />
          <p role="status" className="text-sm text-text-2">
            {yearly ? (
              <>
                <span className="font-semibold text-accent">2 meseca gratis</span> · Pro ušteda{" "}
                <span className="tabular-nums">{formatDin(LIST_PRICE_RSD.pro * 12 - yearlyListPrice("pro"))}</span> din godišnje
              </>
            ) : (
              "Uz godišnju naplatu dobijaš 2 meseca gratis."
            )}
          </p>
        </div>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const featured = Boolean(plan.popular);
          return (
            <article
              key={plan.id}
              aria-labelledby={`landing-plan-${plan.id}`}
              data-spotlight
              className={cn(
                "fr-card flex flex-col p-6 lg:p-7",
                featured && "fr-beam border-transparent bg-[linear-gradient(180deg,rgba(255,117,24,0.10),transparent_45%),var(--surface)] md:-my-3 md:py-9",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 id={`landing-plan-${plan.id}`} className="text-lg font-semibold text-text">
                  {plan.name}
                </h3>
                {featured ? (
                  <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-[#120800]">{copy.popular}</span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-text-2">{plan.description}</p>
              <div className="mt-6">
                <PlanPrice plan={plan} yearly={yearly} />
              </div>
              <p className="mt-5 inline-flex items-center gap-2 text-sm text-text">
                <Users size={15} aria-hidden="true" className="text-accent" />
                {plan.users}
              </p>
              <Link
                href={ctaHref(plan)}
                prefetch={false}
                className={cn("fr-btn focus-ring mt-6 w-full", featured ? "fr-btn-primary" : "fr-btn-ghost")}
              >
                {ctaLabel(plan)}
              </Link>
              <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-text-2">{plan.includes}</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-text">
                    <Check size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <div className="fr-card mt-10 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="px-6 pt-5 text-left text-base font-semibold text-text">{copy.compareTitle}</caption>
          <thead>
            <tr className="border-b border-border text-text-2">
              <td className="px-6 py-3" />
              {PLANS.map((plan) => (
                <th key={plan.id} scope="col" className={cn("px-4 py-3 text-center font-semibold", plan.popular ? "text-accent" : "text-text")}>
                  {plan.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, ...cells]) => (
              <tr key={label} className="border-b border-border/60 last:border-0">
                <th scope="row" className="px-6 py-3 text-left font-medium text-text-2">{label}</th>
                {cells.map((cell, index) => (
                  <td key={index} className="px-4 py-3 text-center text-text">
                    <CellValue value={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        <Link href="/premium#poredjenje" className={textLinkClass}>
          {landing.compareLink}
        </Link>
        <LandingPilot />
      </div>
    </section>
  );
}
