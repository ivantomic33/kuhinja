import { Calculator, ClipboardList, Route, Tags } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing;
const icons = [ClipboardList, Tags, Calculator] as const;

// One ingredient row from the recipe in /landing/pileca-supa.webp.
const formula = [
  { value: "0,25", unit: "kg", label: "Količina" },
  { value: "600", unit: "din/kg", label: "Nabavna cena" },
  { value: "150,00", unit: "din", label: "Trošak" },
] as const;

/** Three steps as raised cards on a rail; a light runs between the numbers. */
export function LandingSteps() {
  const last = copy.howItWorksSteps.length - 1;

  return (
    <section aria-labelledby="how-it-works-title" className="flex flex-col items-center text-center">
      <SectionEyebrow icon={Route}>Od nabavke do tanjira</SectionEyebrow>
      <h2 id="how-it-works-title" className={`${sectionTitleClass} mt-4`}>{copy.howItWorksTitle}</h2>

      <ol className="landing-stagger mt-10 grid w-full gap-4 text-left md:grid-cols-3 md:gap-5">
        {copy.howItWorksSteps.map(({ title, body }, index) => {
          const Icon = icons[index] ?? Calculator;
          return (
            <li key={title} className="relative min-w-0">
              <div data-spotlight className="fx-card fx-spot-border flex h-full flex-col rounded-xl p-5 sm:p-6">
                <div aria-hidden="true" className="flex items-center gap-4">
                  <span className="landing-step-num fx-step-badge grid size-12 shrink-0 place-items-center rounded-xl text-accent">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-3 tabular-nums">
                    Korak {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-5 text-ui-lg font-semibold tracking-tight text-text">
                  <span className="sr-only">Korak {index + 1}: </span>
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-2">{body}</p>
              </div>
              {index < last ? (
                <span
                  aria-hidden="true"
                  className="landing-step-line fx-step-rail absolute left-[calc(100%-0.25rem)] top-12 z-10 hidden w-[calc(1.25rem+0.5rem)] md:block"
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="fx-card mt-4 flex w-full flex-col items-center gap-3 rounded-xl px-5 py-5 sm:flex-row sm:justify-between sm:px-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">
          Primer: pileće meso u pilećoj supi
        </p>
        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-sm sm:gap-x-3">
          {formula.map(({ value, unit, label }, index) => (
            <span key={label} className="contents">
              {index > 0 ? (
                <span aria-hidden="true" className="text-lg font-semibold text-text-3">{index === 1 ? "×" : "="}</span>
              ) : null}
              <span
                className={`inline-flex items-baseline gap-1 rounded-md border px-2.5 py-1 tabular-nums ${index === 2 ? "landing-formula-result border-accent/40 bg-accent/10 text-accent shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--accent)_60%,transparent)]" : "border-border-strong bg-background text-text"}`}
              >
                <span className="sr-only">{label}: </span>
                <span className="font-semibold">{value}</span>
                <span className="text-xs text-text-2">{unit}</span>
              </span>
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
