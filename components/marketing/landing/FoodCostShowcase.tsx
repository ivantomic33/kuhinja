import { Check } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import {
  demoFoodCostPct,
  demoMargin,
  demoPortionCost,
  demoRecipe,
  formatDemoDin,
  formatDemoPct,
} from "./demo-data";
import { SectionHeading } from "./SectionHeading";

const TARGET_LOW = 28;
const TARGET_HIGH = 32;

export function FoodCostShowcase() {
  const copy = sr.marketing.home;
  const t = copy.costTable;
  const marginPct = 100 - demoFoodCostPct;

  return (
    <section aria-labelledby="cost-title" className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
      <div>
        <SectionHeading id="cost-title" align="left" eyebrow={copy.costEyebrow} title={copy.costTitle} subtitle={copy.costSubtitle} />
        <ul className="mt-8 space-y-3">
          {copy.costPoints.map((point) => (
            <li key={point} className="flex items-start gap-3 text-text">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                <Check size={14} aria-hidden="true" />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>

      <figure data-spotlight className="fr-card p-5 sm:p-7">
        <figcaption className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-lg font-semibold text-text">{demoRecipe.name}</span>
          <span className="rounded-full bg-accent/12 px-2.5 py-1 text-[11px] font-medium text-accent">{copy.demoBadge}</span>
        </figcaption>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <caption className="sr-only">
              {demoRecipe.name}: {t.portionCost} {formatDemoDin(demoPortionCost)} din ({copy.demoBadge})
            </caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-text-2">
                <th scope="col" className="pb-3 font-medium">{t.ingredient}</th>
                <th scope="col" className="pb-3 text-right font-medium">{t.quantity}</th>
                <th scope="col" className="pb-3 text-right font-medium">{t.price}</th>
                <th scope="col" className="pb-3 text-right font-medium">{t.cost}</th>
              </tr>
            </thead>
            <tbody>
              {demoRecipe.ingredients.map((item) => (
                <tr key={item.name} className="border-b border-border/60">
                  <th scope="row" className="py-3 text-left font-medium text-text">{item.name}</th>
                  <td className="py-3 text-right tabular-nums text-text-2">{item.qty}</td>
                  <td className="py-3 text-right tabular-nums text-text-2">{item.price}</td>
                  <td className="py-3 text-right tabular-nums text-text">{formatDemoDin(item.cost)} din</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className="pt-4 text-left font-semibold text-text">{t.total}</th>
                <td className="pt-4 text-right text-base font-semibold tabular-nums text-accent">{formatDemoDin(demoPortionCost)} din</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <dl className="mt-6 grid grid-cols-3 gap-3">
          {[
            [t.salePrice, `${formatDemoDin(demoRecipe.salePrice)} din`],
            [t.foodCost, formatDemoPct(demoFoodCostPct)],
            [t.margin, `${formatDemoDin(demoMargin)} din`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-border bg-black/20 p-3">
              <dt className="text-[11px] leading-tight text-text-2">{label}</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-text sm:text-base">{value}</dd>
            </div>
          ))}
        </dl>

        {/* Profitability: share of the sale price that goes to ingredients vs what is left. */}
        <div className="mt-6" aria-hidden="true">
          <div className="relative h-3 overflow-hidden rounded-full bg-white/8">
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent to-accent-hover"
              style={{ width: `${demoFoodCostPct}%` }}
            />
            <span
              className="absolute inset-y-0 border-x border-dashed border-white/50"
              style={{ left: `${TARGET_LOW}%`, width: `${TARGET_HIGH - TARGET_LOW}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-text-2">
            <span>
              {t.foodCost} {formatDemoPct(demoFoodCostPct)}
            </span>
            <span>{copy.cards.target}</span>
            <span>
              {t.margin} {formatDemoPct(marginPct)}
            </span>
          </div>
        </div>
      </figure>
    </section>
  );
}
