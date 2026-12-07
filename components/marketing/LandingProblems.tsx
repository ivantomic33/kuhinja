import { Check, PackageCheck, ReceiptText, TrendingUp, TriangleAlert } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing;
const icons = [ReceiptText, TrendingUp, PackageCheck] as const;
/** How long each ticket has been waiting on the rail. */
const lateBy = ["12 min", "7 min", "18 min"] as const;
/** Slight hang angle per ticket; straightens on hover. */
const tilts = ["md:-rotate-1", "md:rotate-[0.6deg]", "md:-rotate-[0.8deg]"] as const;

/** Problems styled as kitchen order tickets hanging from a rail. */
export function LandingProblems() {
  return (
    <section aria-labelledby="problem-title">
      <SectionEyebrow icon={TriangleAlert}>Bonovi koji kasne</SectionEyebrow>
      <h2 id="problem-title" className={`${sectionTitleClass} mt-4 max-w-2xl`}>
        {copy.problemTitle}
      </h2>
      <div className="relative mt-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 hidden h-2 rounded-full border border-border-strong bg-surface-3 md:block"
        />
        <ul className="landing-stagger grid gap-5 md:grid-cols-3 md:gap-x-6 md:gap-y-0 md:px-6 md:pt-1">
          {copy.problemQuestions.map((question, index) => {
            const Icon = icons[index];
            return (
              <li
                key={question}
                className={`relative flex min-w-0 flex-col md:row-span-4 md:grid md:grid-rows-subgrid md:origin-top md:transition-[rotate] md:duration-300 md:ease-[var(--ease-out)] motion-safe:md:hover:rotate-0 ${tilts[index]}`}
              >
                <span aria-hidden="true" className="mx-auto hidden h-3 w-10 rounded-b-sm bg-accent/80 md:block" />
                <div className="landing-ticket flex grow flex-col md:row-span-3 md:grid md:grid-rows-subgrid rounded-t-lg border border-b-0 border-border-strong/80 bg-[linear-gradient(180deg,var(--surface-2),var(--surface))] px-5 pb-8 pt-4 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--text)_6%,transparent)] transition-[translate] duration-300 ease-[var(--ease-out)] motion-safe:hover:translate-y-1">
                  <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="tabular-nums">Bon #{String(index + 1).padStart(2, "0")}</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] text-danger-text">
                        <span aria-hidden="true" className="landing-ping size-1.5 rounded-full bg-danger" />
                        kasni {lateBy[index]}
                      </span>
                    </span>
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
