import { Eye, LayoutGrid, Lightbulb, Network, PackageCheck, CalendarCheck, type LucideIcon } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { SectionHeading } from "./SectionHeading";

const ICONS: LucideIcon[] = [LayoutGrid, Eye, PackageCheck, CalendarCheck, Network, Lightbulb];

export function WhyFoodrino() {
  const copy = sr.marketing.home;
  return (
    <section aria-labelledby="why-title">
      <SectionHeading id="why-title" eyebrow={copy.whyEyebrow} title={copy.whyTitle} />
      <ul className="landing-stagger mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {copy.why.map((item, index) => {
          const Icon = ICONS[index];
          return (
            <li key={item.title} data-spotlight data-tilt className="fr-card p-6">
              <span className="fr-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-text">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{item.body}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
