"use client";

import { useMemo } from "react";
import { ArrowRight, Check, Search, X } from "lucide-react";
import type { CourseGroup } from "@/components/tutorial/AcademyLessons";
import {
  TUTORIAL_FLOW,
  TUTORIAL_GLOSSARY,
  tutorialCopy as copy,
  type TutorialModule,
} from "@/content/tutorial";
import { fold, termLesson } from "@/lib/tutorial/academy";
import { cn } from "@/lib/utils/cn";

function lessonClick(onOpen: (id: string) => void, id: string) {
  return (event: React.MouseEvent) => {
    event.preventDefault();
    onOpen(id);
  };
}

/* ── Pregled ─────────────────────────────────────────────────────────── */

type OverviewProps = {
  groups: CourseGroup[];
  lesson: TutorialModule | undefined;
  recommended: TutorialModule | null;
  read: string[];
  doneCount: number;
  total: number;
  percent: number;
  onOpen: (id: string) => void;
};

export function AcademyOverview({ groups, lesson, recommended, read, doneCount, total, percent, onOpen }: OverviewProps) {
  const allDone = total > 0 && doneCount === total;
  const modulesDone = groups.filter((g) => g.done === g.modules.length).length;
  // Continue where the user is, unless that lesson is read and another one is not.
  const resume = lesson && read.includes(lesson.id) && recommended ? recommended : lesson;

  return (
    <div className="ac-overview">
      <section aria-labelledby="ac-resume-title" className="ac-resume">
        <div className="ac-resume-main">
          <span className="ac-eyebrow">{allDone ? copy.allDoneShort : doneCount ? copy.continueLearning : copy.start}</span>
          {allDone ? (
            <>
              <h2 id="ac-resume-title">{copy.allDone}</h2>
            </>
          ) : resume ? (
            <>
              <h2 id="ac-resume-title">{resume.title}</h2>
              <p>{resume.summary}</p>
              <a href={`#${resume.id}`} onClick={lessonClick(onOpen, resume.id)} className="ac-btn is-primary">
                {doneCount ? copy.continueLearning : copy.start}
                <ArrowRight aria-hidden="true" />
              </a>
            </>
          ) : null}
        </div>
        <dl className="ac-stats">
          <div>
            <dt>{copy.yourProgress}</dt>
            <dd>
              <b className="is-accent">{percent}%</b>
              <span>{copy.progress(doneCount, total)}</span>
              <progress className="ac-bar" value={doneCount} max={total} aria-hidden="true" />
            </dd>
          </div>
          <div>
            <dt>{copy.overviewModules}</dt>
            <dd>
              <b>
                {modulesDone}/{groups.length}
              </b>
              <span>{copy.modulesDone(modulesDone, groups.length)}</span>
            </dd>
          </div>
          {recommended && !allDone ? (
            <div>
              <dt>{copy.nextRecommended}</dt>
              <dd>
                <a href={`#${recommended.id}`} onClick={lessonClick(onOpen, recommended.id)} className="ac-textlink">
                  {recommended.title}
                  <ArrowRight aria-hidden="true" />
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section aria-labelledby="ac-ov-modules" className="ac-ov-modules">
        <h2 id="ac-ov-modules" className="ac-col-title">{copy.overviewModules}</h2>
        <ul className="ac-ov-grid">
          {groups.map((g) => {
            const complete = g.done === g.modules.length;
            return (
              <li key={g.id} className={cn("ac-ov-card", complete && "is-complete")}>
                <div className="ac-mod-top">
                  <span className="ac-mod-num">{copy.moduleLabel(g.number)}</span>
                  {complete ? (
                    <span className="ac-mod-done">
                      <Check aria-hidden="true" />
                      {copy.moduleDone}
                    </span>
                  ) : (
                    <span className="ac-mod-pct">{Math.round((g.done / g.modules.length) * 100)}%</span>
                  )}
                </div>
                <h3 className="ac-mod-title">{g.title}</h3>
                <span className="ac-mod-meta">{copy.progress(g.done, g.modules.length)}</span>
                <progress
                  className="ac-bar"
                  value={g.done}
                  max={g.modules.length}
                  aria-label={copy.moduleProgressAria(g.title, g.done, g.modules.length)}
                />
                <ol className="ac-ov-lessons">
                  {g.modules.map((m) => {
                    const done = read.includes(m.id);
                    return (
                      <li key={m.id}>
                        <a href={`#${m.id}`} onClick={lessonClick(onOpen, m.id)}>
                          <span className={cn("ac-row-ic", done && "is-done")}>
                            {done ? <Check aria-hidden="true" /> : null}
                            <span className="sr-only">{done ? copy.markedRead : copy.unread}</span>
                          </span>
                          {m.title}
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/* ── Kako se sve povezuje ───────────────────────────────────────────── */

type FlowProps = {
  flow: typeof TUTORIAL_FLOW;
  modules: TutorialModule[];
  read: string[];
  cook: boolean;
  onOpen: (id: string) => void;
};

export function AcademyFlow({ flow, modules, read, cook, onOpen }: FlowProps) {
  return (
    <section aria-labelledby="ac-flow-title" className="ac-flow">
      <header className="ac-view-head">
        <h2 id="ac-flow-title">{copy.flowTitle}</h2>
        <p>{cook ? copy.flowLeadCook : copy.flowLead}</p>
      </header>
      <ol className="ac-road">
        {flow.map((step, index) => {
          const target = modules.find((m) => m.id === step.target);
          const done = read.includes(step.target);
          return (
            <li key={`${step.label}-${index}`} className={cn("ac-road-stage", done && "is-read")}>
              <a
                href={`#${step.target}`}
                onClick={lessonClick(onOpen, step.target)}
                aria-label={target ? `${step.label} — ${copy.flowOpen(target.title)}` : step.label}
                className="ac-road-link"
              >
                <span className="ac-road-node" aria-hidden="true">
                  {done ? <Check /> : String(index + 1).padStart(2, "0")}
                </span>
                <span className="ac-road-text">
                  <b>{step.label}</b>
                  <small>{step.hint}</small>
                  {target && target.title !== step.label ? (
                    <span className="ac-road-lesson">{copy.glossaryLesson(target.title)}</span>
                  ) : null}
                  {done ? <span className="sr-only">{copy.markedRead}</span> : null}
                </span>
              </a>
              {index < flow.length - 1 ? <ArrowRight aria-hidden="true" className="ac-road-arrow" /> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ── Rečnik pojmova ─────────────────────────────────────────────────── */

type GlossaryProps = {
  query: string;
  onQuery: (query: string) => void;
  modules: TutorialModule[];
  onOpen: (id: string) => void;
};

export function AcademyGlossary({ query, onQuery, modules, onOpen }: GlossaryProps) {
  const letters = useMemo(() => {
    const q = fold(query.trim());
    const terms = TUTORIAL_GLOSSARY.filter(
      (g) => !q || fold(g.term).includes(q) || fold(g.definition).includes(q),
    ).sort((a, b) => a.term.localeCompare(b.term, "sr-Latn"));
    const byLetter = new Map<string, typeof terms>();
    for (const term of terms) {
      const letter = term.term.charAt(0).toLocaleUpperCase("sr-Latn");
      byLetter.set(letter, [...(byLetter.get(letter) ?? []), term]);
    }
    return [...byLetter];
  }, [query]);
  const count = letters.reduce((n, [, terms]) => n + terms.length, 0);

  function jump(letter: string) {
    const el = document.getElementById(`ac-letter-${letter}`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  return (
    <section aria-labelledby="ac-glossary-title" className="ac-glossary">
      <header className="ac-view-head is-row">
        <div className="min-w-0">
          <h2 id="ac-glossary-title">{copy.glossaryTitle}</h2>
          <p>
            {copy.glossaryLead} <span className="ac-muted">· {copy.glossaryCount(count)}</span>
          </p>
        </div>
        <label className="ac-field">
          <Search aria-hidden="true" />
          <span className="sr-only">{copy.glossarySearch}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder={copy.glossarySearch}
          />
          {query ? (
            <button type="button" onClick={() => onQuery("")} aria-label={copy.searchClear} className="ac-search-clear">
              <X aria-hidden="true" />
            </button>
          ) : null}
        </label>
      </header>

      {letters.length > 1 ? (
        <nav aria-label={copy.glossaryLetters} className="ac-letters">
          {letters.map(([letter]) => (
            <button key={letter} type="button" onClick={() => jump(letter)}>
              {letter}
            </button>
          ))}
        </nav>
      ) : null}

      {letters.length ? (
        <div className="ac-letter-groups">
          {letters.map(([letter, terms]) => (
            <section key={letter} id={`ac-letter-${letter}`} aria-labelledby={`ac-letter-h-${letter}`} className="ac-letter">
              <h3 id={`ac-letter-h-${letter}`} className="ac-letter-h">{letter}</h3>
              <dl className="ac-terms">
                {terms.map((g) => {
                  const lessonId = termLesson(g.term);
                  const lesson = lessonId ? modules.find((m) => m.id === lessonId) : undefined;
                  return (
                    <div key={g.term} className="ac-term">
                      <dt>{g.term}</dt>
                      <dd>
                        {g.definition}
                        {lesson ? (
                          <a href={`#${lesson.id}`} onClick={lessonClick(onOpen, lesson.id)} className="ac-textlink">
                            {copy.glossaryLesson(lesson.title)}
                            <ArrowRight aria-hidden="true" />
                          </a>
                        ) : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      ) : (
        <p className="ac-empty" role="status">{copy.glossaryEmpty}</p>
      )}
    </section>
  );
}
