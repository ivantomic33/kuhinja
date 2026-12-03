import { ChefHat } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { ModulesShowcase, type ShowcaseModule } from "./ModulesShowcase";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing;

/** Kitchen station each module "lives" at — shown on the order ticket. */
const stations = ["Pass · šef kuhinje", "Hladna komora", "Priprema", "Prijem robe", "Brigada"] as const;
/** Fake ticket times so the rail reads like a real service. */
const times = ["11:45", "11:52", "12:03", "12:10", "12:18"] as const;
const total = String(copy.modules.length).padStart(2, "0");

const modules: ShowcaseModule[] = copy.modules.map((module, index) => ({
  title: module.title,
  body: module.body,
  screenshot: "screenshot" in module ? module.screenshot : null,
  station: stations[index] ?? "",
  time: times[index] ?? "",
}));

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
          <SectionEyebrow icon={ChefHat}>Mise en place</SectionEyebrow>
          <h2 id="modules-title" className={`${sectionTitleClass} mt-4`}>
            {copy.modulesTitle}
          </h2>
        </div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
          <span aria-hidden="true" className="landing-ping size-2 rounded-full bg-accent" />
          Servis u toku · {total} bonova na šini
        </p>
      </header>

      <ModulesShowcase modules={modules} />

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
