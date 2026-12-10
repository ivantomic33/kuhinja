"use client";

import {
  SpotlightComparisonTable,
  type ComparisonGroup,
  type ComparisonPlan,
} from "@/components/ui/spotlight-comparison-table";
import { PLANS } from "@/components/marketing/PlanCard";
import { COMPARE_GROUPS } from "@/lib/billing/compare";
import { formatDin } from "@/lib/billing/list-prices";
import * as sr from "@/lib/i18n/sr";

const COMPARE_PLANS: ComparisonPlan[] = PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  price: formatDin(plan.priceMonthly),
  interval: "din/mes",
  badge: plan.popular ? sr.premium.mostPopular : undefined,
  actionLabel: "Izaberi",
  href: `#plan-${plan.id}`,
}));

const COMPARE_TABLE_GROUPS: ComparisonGroup[] = COMPARE_GROUPS.map((group, groupIndex) => ({
  id: `group-${groupIndex}`,
  label: group.title,
  features: group.rows.map((row, rowIndex) => ({
    id: `feature-${groupIndex}-${rowIndex}`,
    label: row.label,
    values: row.values,
  })),
}));

const LABELS = {
  caption: "Free, Pro i Business",
  features: "Funkcije",
  differences: "Samo razlike",
  included: "Uključeno",
  notIncluded: "Nije uključeno",
  unavailable: "—",
  selectPlan: "Izaberi paket za poređenje",
  empty: "Paketi trenutno nisu dostupni.",
  allShared: "Paketi imaju iste funkcije.",
  hidden: (count: number) => `${count} skriveno`,
};

export function PlanCompare() {
  return (
    <section
      id="poredjenje"
      aria-labelledby="compare-title"
      className="mx-auto mt-4 w-full min-w-0 max-w-[960px] scroll-mt-[88px]"
    >
      <div className="mb-5 text-center">
        <h2 id="compare-title" className="text-ui-kpi font-semibold tracking-tight text-text">
          Poređenje paketa
        </h2>
        <p className="mt-2 text-sm text-text-2">
          Šta dobijaš u Free, Pro i Business paketu. Izaberi paket da ga istakneš.
        </p>
      </div>

      <SpotlightComparisonTable
        plans={COMPARE_PLANS}
        groups={COMPARE_TABLE_GROUPS}
        defaultSelectedPlanId="pro"
        labels={LABELS}
      />

      <p className="mt-4 text-center text-sm text-text-2">
        Free plan je besplatan zauvek. Paket menjaš ili otkazuješ u Podešavanjima.
        <a href="#plans" className="ml-3 font-semibold text-text underline-offset-2 hover:underline">
          Nazad na pakete
        </a>
      </p>
    </section>
  );
}
