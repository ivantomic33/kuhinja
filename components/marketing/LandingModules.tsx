import {
  Calculator,
  CalendarDays,
  ChefHat,
  ClipboardList,
  Package,
  TrendingUp,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

const icons = [Package, ChefHat, Calculator, ClipboardList, ClipboardList, CalendarDays] as const;

export function LandingModules() {
  return (
    <section id="funkcije" aria-labelledby="modules-title" className="scroll-mt-24">
      <h2
        id="modules-title"
        className="mb-6 text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        {copy.modulesTitle}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {copy.modules.map((module, index) => {
          const Icon = icons[index] ?? TrendingUp;
          return (
            <article
              key={module.title}
              tabIndex={0}
              className="landing-feature-card focus-ring rounded-xl border border-border bg-surface p-5 outline-none"
            >
              <Icon className="mb-4 size-6 text-accent" aria-hidden="true" />
              <h3 className="text-base font-semibold tracking-tight text-text">
                {module.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{module.body}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
