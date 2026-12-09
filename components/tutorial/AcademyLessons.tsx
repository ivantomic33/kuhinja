"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookA,
  Check,
  ChevronDown,
  Info,
  Lightbulb,
  ListOrdered,
  Network,
  NotebookPen,
} from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { AcademyVisual } from "@/components/tutorial/AcademyVisual";
import {
  TUTORIAL_FLOW,
  TUTORIAL_GLOSSARY,
  tutorialCopy as copy,
  type TutorialModule,
} from "@/content/tutorial";
import type { PlanId } from "@/lib/plan/entitlements";
import { LESSON_TERMS, type AcademyGroup } from "@/lib/tutorial/academy";
import { cn } from "@/lib/utils/cn";

export type CourseGroup = AcademyGroup & { modules: TutorialModule[]; done: number };

type Props = {
  cook: boolean;
  locks: Record<string, PlanId | null>;
  groups: CourseGroup[];
  modules: TutorialModule[];
  flow: typeof TUTORIAL_FLOW;
  lesson: TutorialModule;
  recommended: TutorialModule | null;
  read: string[];
  navTick: number;
  onOpen: (id: string) => void;
  onToggleRead: (id: string) => void;
  onNext: (id: string) => void;
  onTerm: (term: string) => void;
};

/** "Šef: …" / "Kuvar: …" steps get a small role tag instead of a bold prefix. */
const ROLE_PREFIX = /^(Šef|Kuvar|Excel|Kasa): /;

/** Lessons right before / after this one in "Kako se sve povezuje" (only real flow links). */
function flowNeighbours(flow: typeof TUTORIAL_FLOW, id: string, visible: Set<string>) {
  const from = new Set<string>();
  const to = new Set<string>();
  flow.forEach((step, index) => {
    if (step.target !== id) return;
    const before = flow[index - 1]?.target;
    const after = flow[index + 1]?.target;
    if (before && before !== id && visible.has(before)) from.add(before);
    if (after && after !== id && visible.has(after)) to.add(after);
  });
  return { from: [...from], to: [...to] };
}

export function AcademyLessons({
  cook,
  locks,
  groups,
  modules,
  flow,
  lesson,
  recommended,
  read,
  navTick,
  onOpen,
  onToggleRead,
  onNext,
  onTerm,
}: Props) {
  const lessonRef = useRef<HTMLElement>(null);
  const activeGroup = groups.find((g) => g.modules.includes(lesson)) ?? groups[0];
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(activeGroup ? [activeGroup.id] : []));

  // Keep the active lesson's module open in "Sadržaj kursa".
  useEffect(() => {
    if (!activeGroup) return;
    setExpanded((prev) => (prev.has(activeGroup.id) ? prev : new Set(prev).add(activeGroup.id)));
  }, [activeGroup]);

  // After a user picks a lesson, bring its top into view when it is off screen (stacked layouts).
  useEffect(() => {
    if (navTick === 0) return;
    const el = lessonRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }, [navTick, lesson.id]);

  const index = modules.indexOf(lesson);
  const prev = modules[index - 1] ?? null;
  const after = modules[index + 1] ?? null;
  const isRead = read.includes(lesson.id);
  const lock = locks[lesson.id] ?? null;
  const groupIndex = activeGroup ? activeGroup.modules.indexOf(lesson) : 0;
  const visible = new Set(modules.map((m) => m.id));
  const neighbours = flowNeighbours(flow, lesson.id, visible);
  const terms = (LESSON_TERMS[lesson.id] ?? []).flatMap((t) => TUTORIAL_GLOSSARY.filter((g) => g.term === t));
  const titleOf = (id: string) => modules.find((m) => m.id === id)?.title ?? id;

  function toggleGroup(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function lessonLink(id: string, event: React.MouseEvent) {
    event.preventDefault();
    onOpen(id);
  }

  return (
    <div className="ac-work">
      <aside aria-labelledby="ac-progress-title" className="ac-progress">
        <h2 id="ac-progress-title" className="ac-col-title">{copy.yourProgress}</h2>

        <div className="ac-now">
          <div>
            <span className="ac-now-label">{copy.currentLesson}</span>
            <span className="ac-now-title">{lesson.title}</span>
          </div>
          {recommended ? (
            <a href={`#${recommended.id}`} onClick={(e) => lessonLink(recommended.id, e)} className="ac-now-next">
              <span className="ac-now-label">{copy.nextRecommended}</span>
              <span className="ac-now-title">
                {recommended.title}
                <ArrowRight aria-hidden="true" />
              </span>
            </a>
          ) : null}
        </div>

        <ul className="ac-mods">
          {groups.map((g) => {
            const active = g === activeGroup;
            const complete = g.done === g.modules.length;
            const pct = Math.round((g.done / g.modules.length) * 100);
            const target = g.modules.find((m) => !read.includes(m.id)) ?? g.modules[0];
            return (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => target && onOpen(active ? lesson.id : target.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn("ac-mod", complete && "is-complete")}
                >
                  <span className="ac-mod-top">
                    <span className="ac-mod-num">{copy.moduleLabel(g.number)}</span>
                    {complete ? (
                      <span className="ac-mod-done">
                        <Check aria-hidden="true" />
                        {copy.moduleDone}
                      </span>
                    ) : (
                      <span className="ac-mod-pct">{pct}%</span>
                    )}
                  </span>
                  <span className="ac-mod-title">{g.title}</span>
                  <span className="ac-mod-meta">{copy.progress(g.done, g.modules.length)}</span>
                  <progress
                    className="ac-bar"
                    value={g.done}
                    max={g.modules.length}
                    aria-label={copy.moduleProgressAria(g.title, g.done, g.modules.length)}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <article ref={lessonRef} aria-labelledby="ac-lesson-title" className="ac-lesson">
        <div key={lesson.id} className="ac-lesson-in">
          <p className="ac-crumb">
            {activeGroup ? (
              <>
                <b>{copy.moduleLabel(activeGroup.number)}</b>
                <span>{activeGroup.title}</span>
                <span aria-hidden="true" className="ac-crumb-sep">/</span>
                <span>{copy.lessonOf(groupIndex + 1, activeGroup.modules.length)}</span>
              </>
            ) : null}
          </p>
          <div className="ac-lesson-titlerow">
            <h2 id="ac-lesson-title">{lesson.title}</h2>
            {lock ? <LockChip plan={lock} /> : null}
            <span className={cn("ac-status", isRead && "is-read")}>
              {isRead ? <Check aria-hidden="true" /> : <span className="ac-dot" aria-hidden="true" />}
              {isRead ? copy.markedRead : copy.unread}
            </span>
          </div>
          <p className="ac-intro">{lesson.summary}</p>

          {lesson.visual ? <AcademyVisual visual={lesson.visual} /> : null}

          <section aria-labelledby="ac-steps-title" className="ac-sec">
            <h3 id="ac-steps-title">
              <ListOrdered aria-hidden="true" />
              {copy.stepsTitle}
            </h3>
            <ol className="ac-steps">
              {lesson.steps.map((step, i) => {
                const role = ROLE_PREFIX.exec(step)?.[1];
                return (
                  <li key={i} className="ac-step">
                    <span className="ac-step-n" aria-hidden="true">{i + 1}</span>
                    <p>
                      {role ? <span className="ac-role">{role}</span> : null}
                      {role ? step.slice(role.length + 2) : step}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>

          {lesson.example ? (
            <section aria-labelledby="ac-example-title" className="ac-sec">
              <h3 id="ac-example-title">
                <NotebookPen aria-hidden="true" />
                {copy.exampleTitle}
              </h3>
              <div className="ac-example">
                <p className="ac-example-title">{lesson.example.title}</p>
                <ul>
                  {lesson.example.lines.map((line, i) => <li key={i}>{line}</li>)}
                </ul>
              </div>
            </section>
          ) : null}

          {lesson.tips?.length ? (
            <section aria-labelledby="ac-tips-title" className="ac-sec">
              <h3 id="ac-tips-title">
                <Lightbulb aria-hidden="true" />
                {copy.tipsTitle}
              </h3>
              <ul className="ac-tips">
                {lesson.tips.map((tip, i) => <li key={i}>{tip}</li>)}
              </ul>
            </section>
          ) : null}

          {lesson.planNote && !cook ? (
            <p className="ac-note">
              <Info aria-hidden="true" />
              <span>
                <b>{copy.importantTitle}:</b> {lesson.planNote}
              </span>
            </p>
          ) : null}

          <footer className="ac-actions">
            <div className="ac-actions-main">
              <Link href={lesson.href} className="ac-btn">
                {lesson.linkLabel}
                <ArrowRight aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => onToggleRead(lesson.id)}
                aria-pressed={isRead}
                className="ac-btn ac-toggle"
              >
                <Check aria-hidden="true" />
                {isRead ? copy.markedRead : copy.markRead}
              </button>
            </div>
            <div className="ac-actions-nav">
              {prev ? (
                <a href={`#${prev.id}`} onClick={(e) => lessonLink(prev.id, e)} className="ac-btn is-ghost">
                  <ArrowLeft aria-hidden="true" />
                  {copy.prev}
                </a>
              ) : null}
              <button type="button" onClick={() => onNext(lesson.id)} className="ac-btn is-primary">
                {after ? copy.next : copy.finish}
                <ArrowRight aria-hidden="true" />
              </button>
            </div>
          </footer>
        </div>
      </article>

      <aside aria-labelledby="ac-course-title" className="ac-course">
        <div className="ac-panel">
          <div className="ac-panel-head">
            <h2 id="ac-course-title" className="ac-col-title">{copy.courseContent}</h2>
            <span className="ac-panel-meta">{copy.lessonsCount(modules.length)}</span>
          </div>
          {groups.map((g) => {
            const open = expanded.has(g.id);
            const listId = `ac-cg-${g.id}`;
            return (
              <div key={g.id} className="ac-cg">
                <h3>
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.id)}
                    aria-expanded={open}
                    aria-controls={listId}
                    className="ac-cg-head"
                  >
                    <span className="ac-cg-name">
                      <span className="ac-cg-num">{g.number}</span>
                      <span className="ac-cg-title">{g.title}</span>
                    </span>
                    <span className="ac-cg-count">
                      {g.done}/{g.modules.length}
                    </span>
                    <ChevronDown aria-hidden="true" className="ac-cg-chev" />
                  </button>
                </h3>
                <ol id={listId} hidden={!open} className="ac-cg-list">
                  {g.modules.map((m, i) => {
                    const done = read.includes(m.id);
                    const current = m.id === lesson.id;
                    const rowLock = locks[m.id] ?? null;
                    return (
                      <li key={m.id}>
                        <a
                          href={`#${m.id}`}
                          onClick={(e) => lessonLink(m.id, e)}
                          aria-current={current ? "true" : undefined}
                          className="ac-row"
                        >
                          <span className={cn("ac-row-ic", done && "is-done")}>
                            {done ? <Check aria-hidden="true" /> : null}
                            <span className="sr-only">{done ? copy.markedRead : copy.unread}</span>
                          </span>
                          <span className="ac-row-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                          <span className="ac-row-title">{m.title}</span>
                          {rowLock ? <LockChip plan={rowLock} /> : null}
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>

        {terms.length ? (
          <section aria-labelledby="ac-terms-title" className="ac-panel ac-ctx">
            <h2 id="ac-terms-title" className="ac-ctx-title">
              <BookA aria-hidden="true" />
              {copy.relatedTerms}
            </h2>
            <dl className="ac-ctx-terms">
              {terms.slice(0, 4).map((t) => (
                <div key={t.term}>
                  <dt>{t.term}</dt>
                  <dd>{t.definition}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={() => onTerm("")} className="ac-textlink">
              {copy.allTerms}
              <ArrowRight aria-hidden="true" />
            </button>
          </section>
        ) : null}

        {neighbours.from.length || neighbours.to.length ? (
          <section aria-labelledby="ac-related-title" className="ac-panel ac-ctx">
            <h2 id="ac-related-title" className="ac-ctx-title">
              <Network aria-hidden="true" />
              {copy.relatedModules}
            </h2>
            <ul className="ac-ctx-links">
              {neighbours.from.map((id) => (
                <li key={`from-${id}`}>
                  <a href={`#${id}`} onClick={(e) => lessonLink(id, e)}>
                    <span>{copy.comesFrom}</span>
                    <b>{titleOf(id)}</b>
                  </a>
                </li>
              ))}
              {neighbours.to.map((id) => (
                <li key={`to-${id}`}>
                  <a href={`#${id}`} onClick={(e) => lessonLink(id, e)}>
                    <span>{copy.leadsTo}</span>
                    <b>{titleOf(id)}</b>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
