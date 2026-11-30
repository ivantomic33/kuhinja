import {
  Calculator,
  ClipboardList,
  Package,
  ShoppingCart,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

const icons = [Calculator, Package, ShoppingCart, ClipboardList] as const;

export function LandingModules() {
  return (
    <section id="funkcije" aria-labelledby="modules-title" className="scroll-mt-24">
      <h2
        id="modules-title"
        className="mb-6 text-balance text-ui-2xl sm:mb-8 sm:text-ui-3xl"
      >
        {copy.modulesTitle}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {copy.modules.map((module, index) => {
          const Icon = icons[index];
          return (
            <article
              key={module.title}
              className="rounded-xl border border-border bg-surface p-5 sm:p-6"
            >
              <span className="mb-5 inline-grid size-11 place-items-center rounded-lg border border-border bg-surface-2">
                <Icon className="size-5 text-accent" aria-hidden="true" />
              </span>
              <h3 className="text-ui-xl">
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
