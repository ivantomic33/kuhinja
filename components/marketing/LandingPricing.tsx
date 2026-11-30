"use client";

import { useState } from "react";
import Link from "next/link";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { sr } from "@/lib/i18n/sr";
import { LandingPilot } from "./LandingPilot";
import { textLinkClass } from "./landing-links";
import { PlanCard, PLANS } from "./PlanCard";

export function LandingPricing() {
  const copy = sr.marketing.landing;
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const yearly = period === "yearly";

  return (
    <section id="paketi" aria-labelledby="pricing-title" className="scroll-mt-24 border-t border-border pt-8 sm:pt-12">
      <div id="cenovnik" className="mb-8 flex scroll-mt-24 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="pricing-title"
            className="text-balance text-ui-2xl sm:text-ui-3xl"
          >
            {copy.pricing}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-text-2">
            {copy.pricingLead}
          </p>
        </div>
        <SegmentedControl
          ariaLabel="Period naplate"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "monthly", label: copy.monthly },
            { value: "yearly", label: copy.yearly },
          ]}
        />
      </div>

      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-5">
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} yearly={yearly} compact />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap gap-x-5">
        <Link href="/premium#poredjenje" className={textLinkClass}>
          {copy.compareLink}
        </Link>
        <LandingPilot />
      </div>
    </section>
  );
}
