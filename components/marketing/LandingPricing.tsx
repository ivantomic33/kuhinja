"use client";

import { useState } from "react";
import Link from "next/link";
import { Receipt } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatDin, LIST_PRICE_RSD, yearlyListPrice } from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";
import { LandingContact } from "./LandingContact";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";
import { LandingPilot } from "./LandingPilot";
import { secondaryCtaClass, textLinkClass } from "./landing-links";
import { PlanCard, planGridClass, PLANS } from "./PlanCard";

export function LandingPricing({ contactEmail }: { contactEmail?: string }) {
  const copy = sr.marketing.landing;
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const yearly = period === "yearly";

  return (
    <section id="paketi" aria-labelledby="pricing-title" className="scroll-mt-24">
      <div id="cenovnik" className="mb-8 flex scroll-mt-24 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionEyebrow icon={Receipt}>Cenovnik</SectionEyebrow>
          <h2
            id="pricing-title"
            className={`${sectionTitleClass} mt-4`}
          >
            {copy.pricing}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-text-2">
            {copy.pricingLead}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <SegmentedControl
          ariaLabel="Period naplate"
          className="[&_button]:min-h-11! [&_button]:min-w-11!"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "monthly", label: copy.monthly },
            { value: "yearly", label: copy.yearly, badge: "−17%" },
          ]}
          />
          {yearly ? (
            <p role="status" className="text-sm text-text-2">
              <span className="font-semibold text-success">2 meseca gratis</span> · Pro ušteda{" "}
              <span className="tabular-nums">{formatDin(LIST_PRICE_RSD.pro * 12 - yearlyListPrice("pro"))}</span> din godišnje
            </p>
          ) : (
            <p className="text-sm text-text-2">Uz godišnju naplatu dobijaš 2 meseca gratis.</p>
          )}
        </div>
      </div>

      <div className={planGridClass}>
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} yearly={yearly} compact />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href="/premium#poredjenje" className={textLinkClass}>
          {copy.compareLink}
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <LandingPilot />
          <a href="#demo" className={secondaryCtaClass}>Zakaži demo</a>
        </div>
      </div>
      <LandingContact email={contactEmail} />
    </section>
  );
}
