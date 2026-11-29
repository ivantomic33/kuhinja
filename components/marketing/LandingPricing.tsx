"use client";

import { useState } from "react";
import Link from "next/link";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { textLinkClass } from "./landing-links";
import { PlanCard, PLANS } from "./PlanCard";

export function LandingPricing() {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const yearly = period === "yearly";

  return (
    <section id="paketi" aria-labelledby="pricing-title" className="scroll-mt-24">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="pricing-title"
            className="text-balance text-ui-kpi font-semibold tracking-tight text-text"
          >
            Paketi
          </h2>
          <p className="mt-2 max-w-xl text-sm text-text-2">
            Free ostaje besplatan. Plaćene cene su prikazne u RSD; tačan iznos sa porezom vidiš na naplati.
          </p>
        </div>
        <SegmentedControl
          ariaLabel="Period naplate"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "monthly", label: "Mesečno" },
            { value: "yearly", label: "Godišnje" },
          ]}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} yearly={yearly} compact />
        ))}
      </div>

      <div className="mt-5 text-center">
        <Link href="/premium#poredjenje" className={textLinkClass}>
          Poredi sve funkcije
        </Link>
      </div>
    </section>
  );
}
