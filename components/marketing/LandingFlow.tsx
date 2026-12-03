import { ChefHat, Coins, Truck, UtensilsCrossed, Warehouse, Workflow } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing.flow;
const icons = [Truck, Warehouse, ChefHat, UtensilsCrossed, Coins] as const;

/**
 * Supplier → storeroom → recipe → plate → portion cost, joined by beams that
 * carry a light pulse from one station to the next (after 21st.dev
 * "Animated Beam"). Horizontal from md up, vertical on phones.
 */
export function LandingFlow() {
  const last = copy.nodes.length - 1;

  return (
    <section aria-labelledby="flow-title" className="flex flex-col items-center text-center">
      <SectionEyebrow icon={Workflow}>{copy.eyebrow}</SectionEyebrow>
      <h2 id="flow-title" className={`${sectionTitleClass} mt-4`}>{copy.title}</h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-text-2">{copy.body}</p>

      <ol className="fx-flow landing-stagger mt-10 grid w-full gap-8 text-left md:grid-cols-5 md:gap-4 md:text-center">
        {copy.nodes.map(({ title, body }, index) => {
          const Icon = icons[index] ?? Coins;
          const final = index === last;
          return (
            <li key={title} className="relative flex min-w-0 items-center gap-4 md:flex-col md:gap-3">
              <span
                aria-hidden="true"
                className={`fx-flow-node relative z-10 grid size-14 shrink-0 place-items-center rounded-2xl ${final ? "fx-flow-node-final text-accent-ink" : "text-accent"}`}
              >
                <Icon className="size-6" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-text-3 tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="mt-0.5 block text-ui-lg font-semibold tracking-tight text-text">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-text-2">{body}</span>
              </span>
              {index < last ? <span aria-hidden="true" className="fx-flow-beam" /> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
