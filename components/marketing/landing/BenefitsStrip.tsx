import { BarChart3, BookOpenText, ShieldCheck, Truck, Users, Warehouse, type LucideIcon } from "lucide-react";
import * as sr from "@/lib/i18n/sr";

const ICONS: LucideIcon[] = [BookOpenText, Warehouse, Users, ShieldCheck, BarChart3, Truck];

function Row({ hidden = false }: { hidden?: boolean }) {
  const items = sr.marketing.home.benefits;
  return (
    <ul className="flex shrink-0 items-center gap-3 pr-3" aria-hidden={hidden || undefined}>
      {items.map((label, index) => {
        const Icon = ICONS[index];
        return (
          <li
            key={label}
            className="flex items-center gap-2.5 whitespace-nowrap rounded-full border border-border bg-surface/60 px-4 py-2.5 text-sm font-medium text-text"
          >
            <Icon size={16} aria-hidden="true" className="text-accent" />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

export function BenefitsStrip() {
  return (
    <section aria-label={sr.marketing.home.benefitsLabel} className="fr-marquee -mx-[var(--page-pad)] overflow-hidden py-2">
      <div className="fr-marquee-track flex">
        <Row />
        <Row hidden />
      </div>
    </section>
  );
}
