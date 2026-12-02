import { Check, PackageCheck, ReceiptText, TrendingUp } from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;
const icons = [ReceiptText, TrendingUp, PackageCheck] as const;

/** Problems styled as kitchen order tickets hanging from a rail. */
export function LandingProblems() {
  return (
    <section aria-labelledby="problem-title">
      <h2 id="problem-title" className="max-w-2xl text-balance text-ui-2xl sm:text-ui-3xl">
        {copy.problemTitle}
      </h2>
      <div className="relative mt-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 hidden h-2 rounded-full border border-border-strong bg-surface-3 md:block"
        />
        <ul className="landing-stagger grid gap-5 md:grid-cols-3 md:gap-6 md:px-6 md:pt-1">
          {copy.problemQuestions.map((question, index) => {
            const Icon = icons[index];
            return (
              <li key={question} className="relative flex min-w-0 flex-col">
                <span aria-hidden="true" className="mx-auto hidden h-3 w-10 rounded-b-sm bg-accent/80 md:block" />
                <div className="landing-ticket flex grow flex-col rounded-t-lg border border-b-0 border-border-strong/80 bg-surface px-5 pb-8 pt-4">
                  <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
                    <span aria-hidden="true" className="tabular-nums">Bon #{String(index + 1).padStart(2, "0")}</span>
                    <Icon aria-hidden="true" className="size-5 text-accent" strokeWidth={1.75} />
                  </p>
                  <h3 className="landing-rule mt-3 grow text-balance pt-4 text-ui-lg font-semibold leading-snug tracking-tight text-text">
                    {question}
                  </h3>
                  <p className="landing-rule mt-5 flex items-start gap-2.5 pt-4 text-sm leading-relaxed text-text-2">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                    <span>{copy.problemAnswers[index]}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
