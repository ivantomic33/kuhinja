import { ChefHat } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { ModulesShowcase, type ShowcaseModule } from "./ModulesShowcase";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing;

/** Kitchen station each module "lives" at — shown on the order ticket. */
const stations = [
  "Pass · šef kuhinje",
  "Hladna komora",
  "Priprema",
  "Prijem robe",
  "Brigada",
  "Kancelarija",
  "Linija",
  "Pass · sala",
  "Rashladne vitrine",
  "Kasa",
  "Sala",
  "Menadžer",
] as const;
/** Fake ticket times so the rail reads like a real service. */
const times = ["11:45", "11:52", "12:03", "12:10", "12:18", "12:25", "12:31", "12:40", "12:46", "12:55", "13:02", "13:10"] as const;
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
    </section>
  );
}
