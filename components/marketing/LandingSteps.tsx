import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

export function LandingSteps() {
  return (
    <section id="kako-poceti" aria-labelledby="steps-title" className="scroll-mt-24">
      <h2
        id="steps-title"
        className="mb-6 text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        {sr.marketing.howLabel}
      </h2>
      <ol className="grid gap-4 sm:grid-cols-3">
        {copy.howSteps.map((step, index) => (
          <li
            key={step.title}
            className="rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow)]"
          >
            <span
              aria-hidden="true"
              className="mb-4 inline-flex size-8 items-center justify-center rounded-lg bg-accent text-sm font-semibold text-accent-ink"
            >
              {index + 1}
            </span>
            <h3 className="text-base font-semibold tracking-tight text-text">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-2">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
