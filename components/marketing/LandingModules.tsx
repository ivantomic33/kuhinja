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
const total = String(copy.modules.length).padStart(2, "0");

/**
 * Screenshots ship with padding and a glow around the browser frame: the frame
 * spans 1200×656 px starting at (40, 32) on a 1280×720 canvas. The wrapper has
 * the frame's aspect ratio and the image is offset so only the frame shows.
 */
const frameClass = "relative aspect-[1200/656] w-full overflow-hidden rounded-lg shadow-mockup";
const frameImageClass = "absolute left-[-3.3333%] top-[-4.878%] h-auto w-[106.6667%] max-w-none";

export function LandingModules() {
  return (
    <section id="funkcije" aria-labelledby="modules-title" className="scroll-mt-24">
      <h2
        id="modules-title"
        className="mb-6 text-balance text-ui-2xl sm:mb-8 sm:text-ui-3xl"
      >
        {copy.modulesTitle}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:gap-5">
        {copy.modules.map((module, index) => {
          const Icon = icons[index];
          const screenshot = "screenshot" in module ? module.screenshot : null;
          const featured = index === 0;
          return (
            <article
              key={module.title}
              className={`group relative isolate flex min-w-0 flex-col overflow-hidden rounded-xl border bg-surface transition-colors duration-200 motion-reduce:transition-none ${featured ? "border-accent/35 hover:border-accent/60 sm:col-span-2 lg:grid lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:items-center" : "border-border hover:border-accent/40"}`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -right-16 -z-10 size-80 rounded-full opacity-0 blur-3xl transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none"
                style={{ background: "color-mix(in srgb, var(--accent) 16%, transparent)" }}
              />
              <div className={featured ? "flex flex-col justify-center p-5 sm:p-8 lg:py-10" : "p-5 sm:p-6"}>
                <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
                  <span className={featured ? "text-accent" : undefined}>
                    {featured ? "Srce aplikacije" : "Modul"}
                  </span>
                  <span aria-hidden="true" className="tabular-nums">
                    {String(index + 1).padStart(2, "0")} / {total}
                  </span>
                </p>
                <div className="landing-rule mt-3 flex items-center gap-2.5 pt-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className={featured ? "text-ui-2xl" : "text-ui-xl"}>{module.title}</h3>
                </div>
                <p className={`mt-2 max-w-md leading-relaxed text-text-2 ${featured ? "text-base" : "text-sm"}`}>
                  {module.body}
                </p>
              </div>
              {screenshot ? (
                <figure className={featured ? "px-5 pb-5 sm:px-8 sm:pb-8 lg:py-8 lg:pl-0" : "mt-auto px-5 pb-5 sm:px-6 sm:pb-6"}>
                  <div className={`${frameClass} transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0`}>
                    <Image
                      src={`/landing/${screenshot}.webp`}
                      alt={`Snimak ekrana TreuPlate-a: ${module.title}`}
                      width={1280}
                      height={720}
                      sizes={featured ? "(min-width: 1024px) 760px, 100vw" : "(min-width: 640px) 50vw, 100vw"}
                      loading="lazy"
                      unoptimized
                      className={frameImageClass}
                    />
                  </div>
                </figure>
              ) : null}
            </article>
          );
        })}
      </div>
      <dl className="landing-rule mt-6 grid gap-x-8 gap-y-3 pt-5 text-sm sm:grid-cols-2">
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
