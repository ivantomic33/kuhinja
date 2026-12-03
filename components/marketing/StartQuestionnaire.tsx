"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { primaryCtaClass, secondaryCtaClass, textLinkClass } from "@/components/marketing/landing-links";
import { Questionnaire } from "@/components/ui/questionnaire";
import { sr } from "@/lib/i18n/sr";

const copy = sr.onboarding.questionnaire;
const items = [
  { name: "venue", prompt: copy.venuePrompt, choices: copy.venues, required: true, multiple: false },
  { name: "tools", prompt: copy.toolsPrompt, choices: copy.tools, required: true, multiple: true },
];

type StartPlan = {
  venue: string;
  tools: (typeof copy.tools)[number][];
};

export function StartQuestionnaire() {
  const [plan, setPlan] = useState<StartPlan | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function showPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = new FormData(event.currentTarget);
    const venue = copy.venues.find((choice) => choice.value === answers.get("venue"));
    const selectedTools = answers.getAll("tools");
    const tools = copy.tools.filter((choice) => selectedTools.includes(choice.value));

    if (venue && tools.length) {
      setPlan({ venue: venue.label, tools });
    }
  }

  return (
    <section
      id="plan-za-pocetak"
      aria-labelledby="plan-za-pocetak-title"
      className="grid scroll-mt-24 gap-6 rounded-2xl border border-border bg-surface p-6 sm:p-8 lg:grid-cols-[1fr_1.4fr] lg:gap-12"
    >
      <div>
        <h2 ref={heading} id="plan-za-pocetak-title" tabIndex={-1} className="text-ui-2xl font-semibold tracking-tight text-text">
          {copy.title}
        </h2>
        <p className="mt-2 max-w-md text-sm text-text-2">{copy.description}</p>
      </div>
      {plan ? (
        <div className="grid gap-3">
          <h3
            ref={(element) => { element?.focus(); }}
            tabIndex={-1}
            className="text-base font-semibold text-text"
          >
            {copy.resultTitle(plan.venue)}
          </h3>
          <ul className="grid gap-1">
            {plan.tools.map((tool) => (
              <li key={tool.value}>
                <a href={tool.href} className={`${textLinkClass} gap-2`}>
                  {tool.linkLabel}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={`${secondaryCtaClass} justify-self-start`}
            onClick={() => {
              setPlan(null);
              heading.current?.focus();
            }}
          >
            {copy.restart}
          </button>
        </div>
      ) : (
        <Questionnaire.Root items={items} onSubmit={showPlan} className="grid min-w-0 gap-4">
          <Questionnaire.Progress
            aria-label={copy.progressLabel}
            className="text-sm font-medium tabular-nums text-text-2"
            render={(props, { current, total }) => (
              <div {...props} aria-valuetext={copy.progress(current, total)}>
                {copy.progress(current, total)}
              </div>
            )}
          />
          {items.map(({ name, prompt, choices, required, multiple }) => (
            <Questionnaire.Item key={name} name={name} required={required} multiple={multiple} className="min-w-0">
              <Questionnaire.Title className="mb-3 text-base font-semibold text-text">
                {prompt}
              </Questionnaire.Title>
              <Questionnaire.Choices className="grid gap-2">
                {choices.map(({ value, label }) => (
                  <Questionnaire.Choice key={value} value={value}>{label}</Questionnaire.Choice>
                ))}
              </Questionnaire.Choices>
              <Questionnaire.Error className="mt-2 text-sm text-danger-text">{copy.required}</Questionnaire.Error>
            </Questionnaire.Item>
          ))}
          <div className="flex flex-wrap justify-end gap-2">
            <Questionnaire.Previous className={`${secondaryCtaClass} mr-auto`}>{copy.previous}</Questionnaire.Previous>
            <Questionnaire.Next className={primaryCtaClass}>{copy.next}</Questionnaire.Next>
            <Questionnaire.Submit className={primaryCtaClass}>{copy.submit}</Questionnaire.Submit>
          </div>
        </Questionnaire.Root>
      )}
    </section>
  );
}
