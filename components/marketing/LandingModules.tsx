import Image from "next/image";
import {
  Calculator,
  ClipboardList,
  ListChecks,
  Package,
  ShoppingCart,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

const icons = [Calculator, Package, ListChecks, ShoppingCart, ClipboardList] as const;

export function LandingModules() {
  return (
    <section id="funkcije" aria-labelledby="modules-title" className="scroll-mt-24">
      <h2
        id="modules-title"
        className="mb-6 text-balance text-ui-2xl sm:mb-8 sm:text-ui-3xl"
      >
        {copy.modulesTitle}
      </h2>
      <div className="grid gap-4 sm:grid-cols-6">
        {copy.modules.map((module, index) => {
          const Icon = icons[index];
          const screenshot = "screenshot" in module ? module.screenshot : null;
          return (
            <article
              key={module.title}
              className={`min-w-0 rounded-xl border border-border bg-surface p-5 ${index < 3 ? "sm:col-span-2" : "sm:col-span-3"}`}
            >
              {screenshot ? (
                <figure className="relative mb-5 overflow-hidden rounded-lg border border-border bg-background">
                  <Image
                    src={`/landing/${screenshot}.webp`}
                    alt={`Snimak ekrana TreuPlate-a: ${module.title}`}
                    width={1280}
                    height={720}
                    sizes="(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw"
                    loading="lazy"
                    unoptimized
                    className="h-auto w-full"
                  />
                </figure>
              ) : null}
              <h3 className="flex items-center gap-2.5 text-ui-xl">
                <Icon className="size-5 shrink-0 text-accent" aria-hidden="true" />
                {module.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{module.body}</p>
            </article>
          );
        })}
      </div>
      <dl className="mt-5 grid gap-x-8 gap-y-3 rounded-xl border border-border bg-surface-2 px-5 py-4 text-sm sm:grid-cols-2">
        {copy.glossary.map(({ term, meaning }) => (
          <div key={term}>
            <dt className="font-semibold text-text">{term}</dt>
            <dd className="mt-1 text-text-2">{meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
