"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleHelp, GraduationCap, LifeBuoy, RotateCcw } from "lucide-react";
import { AcademyLessons, type CourseGroup } from "@/components/tutorial/AcademyLessons";
import { AcademySearch } from "@/components/tutorial/AcademySearch";
import { AcademyFlow, AcademyGlossary, AcademyOverview } from "@/components/tutorial/AcademyViews";
import { TUTORIAL_PROMO_DISMISS_KEY } from "@/components/tutorial/TutorialPromo";
import { TUTORIAL_FLOW, TUTORIAL_FLOW_COOK, TUTORIAL_MODULES, tutorialCopy as copy } from "@/content/tutorial";
import type { PlanId } from "@/lib/plan/entitlements";
import { SUPPORT_PATH } from "@/lib/support/tickets";
import { ACADEMY_GROUPS } from "@/lib/tutorial/academy";

const READ_KEY = "treuplate:tutorial-read";

export type TutorialGuideProps = {
  /** Cook (kuvar) sees only the modules available to the cook. */
  cook: boolean;
  /** Lowest plan that unlocks a module, by module id (šef only). */
  locks: Record<string, PlanId | null>;
};

type View = "pregled" | "lekcije" | "tok" | "recnik";
const VIEWS: View[] = ["pregled", "lekcije", "tok", "recnik"];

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

/** Foodrino Academy (/tutorijal): overview, three-column lesson workspace, workflow roadmap, glossary. */
export function TutorialGuide({ cook, locks }: TutorialGuideProps) {
  const modules = useMemo(() => TUTORIAL_MODULES.filter((m) => !cook || m.cook), [cook]);
  const flow = cook ? TUTORIAL_FLOW_COOK : TUTORIAL_FLOW;
  const [read, setRead] = useState<string[]>([]);
  const [view, setView] = useState<View>("lekcije");
  const [lessonId, setLessonId] = useState<string>(modules[0]?.id ?? "");
  const [glossaryQuery, setGlossaryQuery] = useState("");
  /** Bumped on user navigation so the lesson column scrolls into view (not on first load). */
  const [navTick, setNavTick] = useState(0);

  const moduleIds = useMemo(() => new Set(modules.map((m) => m.id)), [modules]);

  // Hash = shareable location: a lesson id (#popis) or a section (#pregled, #lekcije, #tok, #recnik).
  const applyHash = useCallback(
    (hash: string) => {
      if (moduleIds.has(hash)) {
        setLessonId(hash);
        setView("lekcije");
        return true;
      }
      if ((VIEWS as string[]).includes(hash)) {
        setView(hash as View);
        return true;
      }
      return false;
    },
    [moduleIds],
  );

  useEffect(() => {
    const saved = readProgress();
    setRead(saved);
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!moduleIds.has(hash)) {
      // No lesson in the link: open the first lesson not read yet.
      setLessonId(modules.find((m) => !saved.includes(m.id))?.id ?? modules[0]?.id ?? "");
    }
    applyHash(hash);
    // Opening the tutorial once is enough to retire the "Nov si ovde?" card.
    try {
      localStorage.setItem(TUTORIAL_PROMO_DISMISS_KEY, "1");
    } catch {
      /* ignore blocked storage */
    }
  }, [applyHash, moduleIds, modules]);

  // Links to /tutorijal#modul while already on the page only change the hash.
  useEffect(() => {
    function onHash() {
      if (applyHash(decodeURIComponent(window.location.hash.slice(1)))) setNavTick((t) => t + 1);
    }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [applyHash]);

  const groups: CourseGroup[] = useMemo(
    () =>
      ACADEMY_GROUPS.map((g) => {
        const items = g.lessons.flatMap((id) => modules.filter((m) => m.id === id));
        return { ...g, modules: items, done: items.filter((m) => read.includes(m.id)).length };
      }).filter((g) => g.modules.length > 0),
    [modules, read],
  );

  const doneCount = read.filter((id) => moduleIds.has(id)).length;
  const total = modules.length;
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);
  const allDone = total > 0 && doneCount === total;
  const lesson = modules.find((m) => m.id === lessonId) ?? modules[0];
  const recommended = modules.find((m) => !read.includes(m.id) && m.id !== lesson?.id) ?? null;

  function saveRead(next: string[]) {
    writeProgress(next);
    setRead(next);
  }

  function toggleRead(id: string) {
    saveRead(read.includes(id) ? read.filter((x) => x !== id) : [...read, id]);
  }

  function resetProgress() {
    saveRead([]);
    openLesson(modules[0]?.id ?? "");
  }

  function openLesson(id: string) {
    if (!moduleIds.has(id)) return;
    setLessonId(id);
    setView("lekcije");
    history.replaceState(null, "", `#${id}`);
    setNavTick((t) => t + 1);
  }

  function showView(next: View) {
    if (next === "lekcije" && lesson) return openLesson(lesson.id);
    setView(next);
    history.replaceState(null, "", `#${next}`);
  }

  /** "Sledeća lekcija" counts the current one as read, like the old "Dalje" button. */
  function goNext(current: string) {
    if (!read.includes(current)) saveRead([...read, current]);
    const after = modules[modules.findIndex((m) => m.id === current) + 1];
    if (after) openLesson(after.id);
    else showView("recnik");
  }

  function openTerm(term: string) {
    setGlossaryQuery(term);
    showView("recnik");
  }

  const tabs: Array<{ id: View; label: string; href: string }> = [
    { id: "pregled", label: copy.tabOverview, href: "#pregled" },
    { id: "lekcije", label: copy.tabLessons, href: `#${lesson?.id ?? "lekcije"}` },
    { id: "tok", label: copy.tabFlow, href: "#tok" },
    { id: "recnik", label: copy.tabGlossary, href: "#recnik" },
  ];

  return (
    <div className="academy">
      <header className="ac-head">
        <div className="ac-head-top">
          <div className="ac-brand">
            <span className="ac-mark" aria-hidden="true"><GraduationCap /></span>
            <div className="ac-brand-text">
              <h1>
                {copy.brand} <span>{copy.brandAccent}</span>
              </h1>
              <p>{cook ? copy.leadCook : copy.lead}</p>
            </div>
          </div>

          <div className="ac-overall">
            <div className="ac-overall-text">
              <span className="ac-overall-label">{copy.yourProgress}</span>
              <span className="ac-overall-count">
                {allDone ? copy.allDoneShort : copy.progress(doneCount, total)}
              </span>
            </div>
            <div className="ac-overall-meter">
              <span className="ac-overall-pct" aria-hidden="true">{percent}%</span>
              <progress
                className="ac-bar"
                value={doneCount}
                max={Math.max(total, 1)}
                aria-label={copy.progressAria(doneCount, total)}
              />
            </div>
            {doneCount > 0 ? (
              <button type="button" onClick={resetProgress} className="ac-btn is-ghost is-sm">
                <RotateCcw aria-hidden="true" />
                {copy.reset}
              </button>
            ) : null}
          </div>
        </div>

        <div className="ac-navrow">
          <nav aria-label={copy.sectionsLabel} className="ac-tabs">
            {tabs.map((tab) => (
              <a
                key={tab.id}
                href={tab.href}
                onClick={(event) => {
                  event.preventDefault();
                  showView(tab.id);
                }}
                aria-current={view === tab.id ? "page" : undefined}
                className="ac-tab"
              >
                {tab.label}
              </a>
            ))}
          </nav>
          <AcademySearch modules={modules} onLesson={openLesson} onTerm={openTerm} />
        </div>
      </header>

      <div className="ac-body">
        {view === "lekcije" && lesson ? (
          <AcademyLessons
            cook={cook}
            locks={locks}
            groups={groups}
            modules={modules}
            flow={flow}
            lesson={lesson}
            recommended={recommended}
            read={read}
            navTick={navTick}
            onOpen={openLesson}
            onToggleRead={toggleRead}
            onNext={goNext}
            onTerm={openTerm}
          />
        ) : null}
        {view === "pregled" ? (
          <AcademyOverview
            groups={groups}
            lesson={lesson}
            recommended={recommended}
            read={read}
            doneCount={doneCount}
            total={total}
            percent={percent}
            onOpen={openLesson}
          />
        ) : null}
        {view === "tok" ? (
          <AcademyFlow flow={flow} modules={modules} read={read} cook={cook} onOpen={openLesson} />
        ) : null}
        {view === "recnik" ? (
          <AcademyGlossary
            query={glossaryQuery}
            onQuery={setGlossaryQuery}
            modules={modules}
            onOpen={openLesson}
          />
        ) : null}

        <section aria-labelledby="ac-help" className="ac-help">
          <div className="min-w-0">
            <h2 id="ac-help">{copy.helpTitle}</h2>
            <p>{copy.helpText}</p>
          </div>
          <div className="ac-help-links">
            <Link href="/faq" className="ac-btn">
              <CircleHelp aria-hidden="true" />
              {copy.helpFaq}
            </Link>
            <Link href={SUPPORT_PATH} prefetch={false} className="ac-btn">
              <LifeBuoy aria-hidden="true" />
              {copy.helpSupport}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
