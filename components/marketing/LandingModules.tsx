import Image from "next/image";
import {
  Calculator,
  ChefHat,
  ClipboardList,
  ListChecks,
  Package,
  ShoppingCart,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

const icons = [Calculator, Package, ListChecks, ShoppingCart, ClipboardList] as const;
/** Kitchen station each module "lives" at — shown on the order ticket header. */
const stations = ["Pass · šef kuhinje", "Hladna komora", "Priprema", "Prijem robe", "Brigada"] as const;
/** Fake ticket times so the rail reads like a real service. */
const times = ["11:45", "11:52", "12:03", "12:10", "12:18"] as const;
const total = String(copy.modules.length).padStart(2, "0");

/**
 * Screenshots ship with padding and a glow around the browser frame: the frame
 * spans 1200×656 px starting at (40, 32) on a 1280×720 canvas. The wrapper has
 * the frame's aspect ratio and the image is offset so only the frame shows.
 */
const frameClass = "relative aspect-[1200/656] w-full overflow-hidden rounded-md shadow-mockup";
const frameImageClass = "absolute left-[-3.3333%] top-[-4.878%] h-auto w-[106.6667%] max-w-none";

export function LandingModules() {
  return (
    <section
      id="funkcije"
      aria-labelledby="modules-title"
      className="relative isolate scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-bg px-4 py-8 sm:px-8 sm:py-12"
    >
      <div aria-hidden="true" className="landing-tiles kitchen-tiles pointer-events-none absolute inset-0 -z-10" />
      <span
        aria-hidden="true"
        className="kitchen-heat pointer-events-none absolute -top-32 left-1/2 -z-10 h-64 w-[36rem] max-w-full -translate-x-1/2 rounded-full blur-3xl"
      />

      <header className="mb-8 flex flex-col gap-3 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            <ChefHat className="size-4" aria-hidden="true" />
            Mise en place
          </p>
          <h2 id="modules-title" className="mt-2 text-balance text-ui-2xl sm:text-ui-3xl">
            {copy.modulesTitle}
          </h2>
        </div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
          <span aria-hidden="true" className="landing-ping size-2 rounded-full bg-accent" />
          Servis u toku · {total} bonova na šini
        </p>
      </header>

      {/* The pass: a steel ticket rail that the order tickets hang from. */}
      <div aria-hidden="true" className="kitchen-rail mb-[-6px] hidden h-3 rounded-full sm:block" />

      <ol className="landing-stagger grid gap-6 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-8 sm:pt-1">
        {copy.modules.map((module, index) => {
          const Icon = icons[index];
          const screenshot = "screenshot" in module ? module.screenshot : null;
          const featured = index === 0;
          const number = String(index + 1).padStart(2, "0");
          return (
            <li
              key={module.title}
              className={`kitchen-ticket group relative min-w-0 ${featured ? "sm:col-span-2" : index % 2 === 0 ? "kitchen-tilt-r" : "kitchen-tilt-l"}`}
            >
              {/* Clip that holds the ticket on the rail. */}
              <span aria-hidden="true" className="kitchen-clip absolute -top-2 left-1/2 z-10 hidden h-4 w-10 -translate-x-1/2 rounded-sm sm:block" />
              <article
                className={`landing-ticket flex h-full flex-col rounded-t-lg border border-b-0 bg-surface-2 pb-6 transition-colors duration-200 motion-reduce:transition-none ${featured ? "border-accent/40 group-hover:border-accent/70 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center" : "border-border-strong group-hover:border-accent/45"}`}
              >
                <div className={featured ? "flex flex-col justify-center px-5 pt-5 sm:px-8 sm:pt-7 lg:py-8" : "px-5 pt-5 sm:px-6"}>
                  <p className="flex items-center justify-between gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">
                    <span className={featured ? "text-accent" : undefined}>
                      Bon #{number}
                      <span className="text-text-3"> / {total}</span>
                    </span>
                    <span aria-hidden="true" className="tabular-nums">{times[index]}</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-text-3">
                    Stanica: <span className="text-text-2">{stations[index]}</span>
                  </p>

                  <div className="landing-rule mt-3 flex items-center gap-3 pt-4">
                    <span
                      className={`grid shrink-0 place-items-center rounded-full border-2 border-accent/40 bg-accent/10 text-accent transition-transform duration-300 group-hover:rotate-[-8deg] motion-reduce:transition-none ${featured ? "size-11" : "size-9"}`}
                    >
                      <Icon className={featured ? "size-5" : "size-4"} aria-hidden="true" />
                    </span>
                    <h3 className={featured ? "text-ui-2xl" : "text-ui-xl"}>{module.title}</h3>
                  </div>
                  <p className={`mt-3 max-w-md leading-relaxed text-text-2 ${featured ? "text-base" : "text-sm"}`}>
                    {module.body}
                  </p>
                  {featured ? (
                    <p className="mt-4 inline-flex w-fit items-center gap-2 rounded-full border border-accent/35 bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                      <span aria-hidden="true">★</span> Srce aplikacije
                    </p>
                  ) : null}
                </div>

                {screenshot ? (
                  <figure className={featured ? "px-5 pt-5 sm:px-8 lg:py-8 lg:pl-0" : "mt-auto px-5 pt-5 sm:px-6"}>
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
            </li>
          );
        })}
      </ol>

      {/* Glossary as a chalkboard pinned by the pass. */}
      <aside aria-label="Kuhinjski rečnik" className="kitchen-board mt-10 rounded-xl border border-border-strong p-5 sm:p-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          Kuhinjski rečnik
        </p>
        <dl className="landing-rule mt-3 grid gap-x-8 gap-y-4 pt-4 text-sm sm:grid-cols-2">
          {copy.glossary.map(({ term, meaning }) => (
            <div key={term}>
              <dt className="font-semibold text-text">{term}</dt>
              <dd className="mt-1 text-text-2">{meaning}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </section>
  );
}
