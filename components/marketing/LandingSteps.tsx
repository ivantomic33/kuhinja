import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

// One ingredient row from the recipe in /landing/pileca-supa.webp.
const formula = [
  { value: "0,25", unit: "kg", label: "Količina" },
  { value: "600", unit: "din/kg", label: "Nabavna cena" },
  { value: "150,00", unit: "din", label: "Trošak" },
] as const;

export function LandingSteps() {
  return (
    <section
      aria-labelledby="how-it-works-title"
      className="overflow-hidden rounded-xl border border-border bg-surface"
    >
      <div className="px-5 pt-6 sm:px-8 sm:pt-8">
        <h2 id="how-it-works-title" className="text-ui-2xl sm:text-ui-3xl">{copy.howItWorksTitle}</h2>
        <ol className="landing-stagger mt-6 grid gap-6 md:grid-cols-3 md:gap-8">
          {copy.howItWorksSteps.map(({ title, body }, index) => (
            <li key={title} className="relative min-w-0">
              <div aria-hidden="true" className="landing-step flex items-center gap-3">
                <span className="landing-step-num text-ui-3xl font-semibold leading-none tracking-tight tabular-nums text-accent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {index < copy.howItWorksSteps.length - 1 ? (
                  <span className="landing-rule landing-step-line hidden grow md:block" />
                ) : null}
              </div>
              <h3 className="mt-3 font-semibold text-text">
                <span className="sr-only">Korak {index + 1}: </span>
                {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-text-2">{body}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-7 border-t border-border bg-surface-2 px-5 py-4 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
          Primer: pileće meso u pilećoj supi
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm sm:gap-x-3">
          {formula.map(({ value, unit, label }, index) => (
            <span key={label} className="contents">
              {index > 0 ? (
                <span aria-hidden="true" className="text-lg font-semibold text-text-3">{index === 1 ? "×" : "="}</span>
              ) : null}
              <span
                className={`inline-flex items-baseline gap-1 rounded-md border px-2 py-1 tabular-nums sm:px-2.5 ${index === 2 ? "landing-formula-result border-accent/40 bg-accent/10 text-accent" : "border-border-strong bg-background text-text"}`}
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
