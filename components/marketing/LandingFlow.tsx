import { Check, ChefHat, Coins, Soup, Truck, UtensilsCrossed, Warehouse, Workflow } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { FlowRelay } from "./FlowRelay";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing.flow;
const icons = [Truck, Warehouse, ChefHat, UtensilsCrossed, Coins] as const;

/**
 * Supplier → storeroom → recipe → plate → portion cost. FlowRelay lights the
 * stations one by one while a comet fills the beam between them and a
 * "portion" tag walks along it; passed stations get a check and their card's
 * accent bar draws in, ending in a burst on the portion cost. Horizontal from
 * md up, vertical on phones.
 */
export function LandingFlow() {
  const last = copy.nodes.length - 1;

  return (
    <section aria-labelledby="flow-title" className="flex flex-col items-center text-center">
      <SectionEyebrow icon={Workflow}>{copy.eyebrow}</SectionEyebrow>
      <h2 id="flow-title" className={`${sectionTitleClass} mt-4`}>{copy.title}</h2>

      <FlowRelay className="fx-flow landing-stagger mt-10 grid w-full gap-8 text-left md:grid-cols-5 md:gap-4 md:text-center">
        {copy.nodes.map(({ title, body }, index) => {
          const Icon = icons[index] ?? Coins;
          const final = index === last;
          return (
            <li key={title} className="relative flex min-w-0 items-center gap-4 md:flex-col md:gap-3">
              <span
                aria-hidden="true"
                className={`fx-flow-node relative z-10 grid size-14 shrink-0 place-items-center rounded-2xl ${final ? "fx-flow-node-final" : ""}`}
              >
                <Icon className="size-6" strokeWidth={1.75} />
                {final ? (
                  <span className="fx-flow-final-ring" />
                ) : (
                  <span className="fx-flow-check">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className={`fx-flow-step min-w-0 flex-1 md:w-full ${final ? "fx-flow-step-final" : ""}`}>
                <span className="fx-flow-num block font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-text-3 tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="mt-0.5 block text-ui-lg font-semibold tracking-tight text-text">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-text-2">{body}</span>
              </span>
              {index < last ? (
                <span aria-hidden="true" className="fx-flow-beam">
                  <span className="fx-flow-walker">
                    <Soup className="size-3.5" strokeWidth={2} />
                    {copy.walker}
                  </span>
                </span>
              ) : null}
            </li>
          );
        })}
      </FlowRelay>
    </section>
  );
}
