import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

export function LandingProblem() {
  return (
    <section aria-labelledby="problem-title" className="scroll-mt-24">
      <h2
        id="problem-title"
        className="mb-6 text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        {copy.outcomesTitle}
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {copy.outcomes.map((item) => (
          <article
            key={item.title}
            className="rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow)]"
          >
            <h3 className="font-semibold tracking-tight text-text">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-2">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
