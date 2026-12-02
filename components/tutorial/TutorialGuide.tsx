"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookA,
  Check,
  ChevronRight,
  CircleHelp,
  GraduationCap,
  Lightbulb,
  LifeBuoy,
  RotateCcw,
  Search,
} from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { TUTORIAL_PROMO_DISMISS_KEY } from "@/components/tutorial/TutorialPromo";
import {
  TUTORIAL_FLOW,
  TUTORIAL_FLOW_COOK,
  TUTORIAL_GLOSSARY,
  TUTORIAL_MODULES,
  tutorialCopy as copy,
} from "@/content/tutorial";
import type { PlanId } from "@/lib/plan/entitlements";
import { SUPPORT_PATH } from "@/lib/support/tickets";
import { cn } from "@/lib/utils/cn";

const READ_KEY = "treuplate:tutorial-read";

export type TutorialGuideProps = {
  /** Cook (kuvar) sees only the modules available to the cook. */
  cook: boolean;
  /** Lowest plan that unlocks a module, by module id (šef only). */
  locks: Record<string, PlanId | null>;
};

function readProgress(): string[] {
  try {
    const raw = localStorage.getItem(READ_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeProgress(ids: string[]) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(ids));
  } catch {
    /* ignore blocked storage */
  }
}

/** Lowercase and strip Serbian diacritics so "sk" finds "Škart". */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export function TutorialGuide({ cook, locks }: TutorialGuideProps) {
  const modules = useMemo(() => TUTORIAL_MODULES.filter((m) => !cook || m.cook), [cook]);
  const flow = cook ? TUTORIAL_FLOW_COOK : TUTORIAL_FLOW;
  const [read, setRead] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setRead(readProgress());
    // Opening the tutorial once is enough to retire the "Nov si ovde?" card.
    try {
      localStorage.setItem(TUTORIAL_PROMO_DISMISS_KEY, "1");
    } catch {
      /* ignore blocked storage */
    }
  }, []);

  const moduleIds = useMemo(() => new Set(modules.map((m) => m.id)), [modules]);
  const doneCount = read.filter((id) => moduleIds.has(id)).length;
  const total = modules.length;
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  function toggleRead(id: string) {
    setRead((current) => {
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      writeProgress(next);
      return next;
    });
  }

  function resetProgress() {
    writeProgress([]);
    setRead([]);
  }

  const glossary = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return TUTORIAL_GLOSSARY;
    return TUTORIAL_GLOSSARY.filter((g) => fold(g.term).includes(q) || fold(g.definition).includes(q));
  }, [query]);

  return (
    <div className="tut">
      <header className="tut-hero">
        <div className="tut-hero-main">
          <span className="tut-hero-ic" aria-hidden="true"><GraduationCap /></span>
          <div className="min-w-0">
            <h1>{copy.title}</h1>
            <p>{cook ? copy.leadCook : copy.lead}</p>
          </div>
        </div>
        <div className="tut-hero-side">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={copy.progress(doneCount, total)}
            className="progress"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="tut-progress-text">
            {doneCount === total && total > 0 ? copy.allDone : copy.progress(doneCount, total)}
            {doneCount > 0 ? (
              <button type="button" onClick={resetProgress} className="tut-link focus-ring">
                <RotateCcw aria-hidden="true" />
                {copy.reset}
              </button>
            ) : null}
          </p>
          <div className="tut-hero-links">
            <a href={`#${modules[0]?.id ?? "recnik"}`} className="tut-btn is-accent focus-ring">
              {copy.start}
              <ArrowRight aria-hidden="true" />
            </a>
            <a href="#recnik" className="tut-btn focus-ring">
              <BookA aria-hidden="true" />
              {copy.glossaryCta}
            </a>
          </div>
        </div>
      </header>

      <section aria-labelledby="tut-flow" className="tut-card tut-flow">
        <h2 id="tut-flow">{copy.flowTitle}</h2>
        <p className="tut-muted">{cook ? copy.flowLeadCook : copy.flowLead}</p>
        <ol className="tut-flow-list">
          {flow.map((step, index) => (
            <li key={`${step.label}-${index}`}>
              <a href={`#${step.target}`} className="tut-flow-step focus-ring">
                <span className="tut-flow-n" aria-hidden="true">{index + 1}</span>
                <span className="min-w-0">
                  <b>{step.label}</b>
                  <small>{step.hint}</small>
                </span>
              </a>
              {index < flow.length - 1 ? <ChevronRight className="tut-flow-arrow" aria-hidden="true" /> : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="tut-layout">
        <nav aria-label={copy.tocTitle} className="tut-toc">
          <p className="tut-toc-title">{copy.tocTitle}</p>
          <ol>
            {modules.map((m, index) => {
              const Icon = m.icon;
              const isRead = read.includes(m.id);
              return (
                <li key={m.id}>
                  <a href={`#${m.id}`} className="tut-toc-item focus-ring">
                    <span className="tut-toc-n" aria-hidden="true">{index + 1}</span>
                    <Icon aria-hidden="true" />
                    <span className="truncate">{m.title}</span>
                    {isRead ? <Check className="tut-toc-done" aria-label={copy.markedRead} /> : null}
                  </a>
                </li>
              );
            })}
            <li>
              <a href="#recnik" className="tut-toc-item focus-ring">
                <span className="tut-toc-n" aria-hidden="true">·</span>
                <BookA aria-hidden="true" />
                <span className="truncate">{copy.glossaryTitle}</span>
              </a>
            </li>
          </ol>
        </nav>

        <div className="tut-main">
          {modules.map((m, index) => {
            const Icon = m.icon;
            const isRead = read.includes(m.id);
            const lock = locks[m.id] ?? null;
            return (
              <section key={m.id} id={m.id} aria-labelledby={`${m.id}-title`} className={cn("tut-card tut-module", isRead && "is-read")}>
                <header className="tut-module-head">
                  <span className="tut-module-ic" aria-hidden="true"><Icon /></span>
                  <div className="min-w-0 flex-1">
                    <p className="tut-step-label">{copy.stepLabel(index + 1)}</p>
                    <h2 id={`${m.id}-title`}>
                      {m.title}
                      {lock ? <LockChip plan={lock} className="ml-2 align-middle" /> : null}
                    </h2>
                  </div>
                </header>

                <p className="tut-summary">{m.summary}</p>

                <h3 className="tut-h3">{copy.stepsTitle}</h3>
                <ol className="tut-steps">
                  {m.steps.map((step, i) => (
                    <li key={i}>
                      <span className="tut-steps-n" aria-hidden="true">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                {m.example ? (
                  <div className="tut-example">
                    <p className="tut-example-title">{m.example.title}</p>
                    <ul>
                      {m.example.lines.map((line, i) => <li key={i}>{line}</li>)}
                    </ul>
                  </div>
                ) : null}

                {m.tips?.length ? (
                  <div className="tut-tips">
                    <p className="tut-tips-title"><Lightbulb aria-hidden="true" />{copy.tipsTitle}</p>
                    <ul>
                      {m.tips.map((tip, i) => <li key={i}>{tip}</li>)}
                    </ul>
                  </div>
                ) : null}

                {m.planNote && !cook ? <p className="tut-plan-note">{m.planNote}</p> : null}

                <footer className="tut-module-foot">
                  <Link href={m.href} className="tut-btn focus-ring">
                    {m.linkLabel}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleRead(m.id)}
                    aria-pressed={isRead}
                    className={cn("tut-btn focus-ring", isRead && "is-done")}
                  >
                    <Check aria-hidden="true" />
                    {isRead ? copy.markedRead : copy.markRead}
                  </button>
                </footer>
              </section>
            );
          })}

          <section id="recnik" aria-labelledby="recnik-title" className="tut-card tut-glossary">
            <header className="tut-module-head">
              <span className="tut-module-ic" aria-hidden="true"><BookA /></span>
              <div className="min-w-0 flex-1">
                <h2 id="recnik-title">{copy.glossaryTitle}</h2>
                <p className="tut-muted">{copy.glossaryLead}</p>
              </div>
            </header>
            <label className="tut-search">
              <Search aria-hidden="true" />
              <span className="sr-only">{copy.glossarySearch}</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.glossarySearch}
                className="focus-ring"
              />
            </label>
            {glossary.length ? (
              <dl className="tut-terms">
                {glossary.map((g) => (
                  <div key={g.term}>
                    <dt>{g.term}</dt>
                    <dd>{g.definition}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="tut-muted" role="status">{copy.glossaryEmpty}</p>
            )}
          </section>

          <section aria-labelledby="tut-help" className="tut-card tut-help">
            <div className="min-w-0">
              <h2 id="tut-help">{copy.helpTitle}</h2>
              <p className="tut-muted">{copy.helpText}</p>
            </div>
            <div className="tut-hero-links">
              <Link href="/faq" className="tut-btn focus-ring">
                <CircleHelp aria-hidden="true" />
                {copy.helpFaq}
              </Link>
              <Link href={SUPPORT_PATH} prefetch={false} className="tut-btn focus-ring">
                <LifeBuoy aria-hidden="true" />
                {copy.helpSupport}
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
