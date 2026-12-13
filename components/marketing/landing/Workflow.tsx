import type { CSSProperties } from "react";
import { BarChart3, BookOpenText, Calculator, ChefHat, Truck, Warehouse, type LucideIcon } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { SectionHeading } from "./SectionHeading";

const ICONS: LucideIcon[] = [BookOpenText, Calculator, Warehouse, Truck, ChefHat, BarChart3];

export function Workflow() {
  const copy = sr.marketing.home;
  const steps = copy.workflow;

  return (
    <section id="kako-radi" aria-labelledby="workflow-title" className="scroll-mt-24">
      <SectionHeading id="workflow-title" eyebrow={copy.workflowEyebrow} title={copy.workflowTitle} subtitle={copy.workflowSubtitle} />

      <div className="relative mt-14">
        {/* Connector: horizontal from lg, vertical below. Drawn when the section scrolls in. */}
        <div aria-hidden="true" className="absolute inset-x-[8.33%] top-7 hidden h-0.5 rounded-full bg-white/8 lg:block">
          <div className="fr-flow-line h-full origin-left rounded-full bg-gradient-to-r from-accent-hover to-accent" />
        </div>
        <div aria-hidden="true" className="absolute bottom-7 left-[27px] top-7 w-0.5 rounded-full bg-white/8 lg:hidden">
          <div className="fr-flow-line fr-flow-line-y h-full origin-top rounded-full bg-accent" />
        </div>

        <ol className="relative grid gap-6 lg:grid-cols-6 lg:gap-4">
          {steps.map((step, index) => {
            const Icon = ICONS[index];
            return (
              <li
                key={step.title}
                className="fr-flow-node flex items-center gap-4 lg:flex-col lg:text-center"
                style={{ "--node-delay": `${200 + index * 240}ms` } as CSSProperties}
              >
                <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl border border-accent/30 bg-[#15181e] text-accent shadow-[0_0_30px_-8px_rgba(255,117,24,0.5)]">
                  {index === 0 ? <span className="fr-flow-pulse absolute inset-0 rounded-2xl" aria-hidden="true" /> : null}
                  <Icon size={22} aria-hidden="true" />
                  <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-accent text-[10px] font-bold text-[#120800]">
                    {index + 1}
                  </span>
                </span>
                <div>
                  <h3 className="font-semibold text-text">{step.title}</h3>
                  <p className="mt-1 text-sm text-text-2">{step.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
