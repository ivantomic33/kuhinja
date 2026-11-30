import { ChefHat, TrendingUp } from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;
const icons = [TrendingUp, ChefHat] as const;

export function LandingBenefits() {
  return (
    <section aria-labelledby="benefits-title" className="border-t border-border pt-8 sm:pt-12">
      <h2
        id="benefits-title"
        className="mb-6 text-balance text-ui-2xl sm:mb-8 sm:text-ui-3xl"
      >
        {copy.benefitsTitle}
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        {copy.benefits.map(({ title, items }, index) => {
          const Icon = icons[index];
          return (
            <article key={title} className="rounded-xl border border-border bg-surface-2 p-5 sm:p-8">
              <Icon className="mb-4 size-6 text-accent" aria-hidden="true" />
              <h3 className="text-ui-xl">{title}</h3>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-ui-base text-text-2 marker:text-accent">
                {items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
