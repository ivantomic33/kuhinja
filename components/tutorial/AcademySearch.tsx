"use client";

import { useId, useMemo, useState } from "react";
import { BookA, GraduationCap, Search, X } from "lucide-react";
import { TUTORIAL_GLOSSARY, tutorialCopy as copy, type TutorialModule } from "@/content/tutorial";
import { searchAcademy, type SearchHit } from "@/lib/tutorial/academy";
import { cn } from "@/lib/utils/cn";

type Props = {
  modules: TutorialModule[];
  onLesson: (id: string) => void;
  onTerm: (term: string) => void;
};

/** Header search: lessons (title, summary, steps, tips, example) and glossary terms, as an ARIA combobox. */
export function AcademySearch({ modules, onLesson, onTerm }: Props) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const docs = useMemo(
    () =>
      modules.map((m) => ({
        id: m.id,
        title: m.title,
        summary: m.summary,
        body: [...m.steps, ...(m.tips ?? []), ...(m.example?.lines ?? [])],
      })),
    [modules],
  );
  const hits = useMemo(() => searchAcademy(query, docs, TUTORIAL_GLOSSARY), [query, docs]);
  const showList = open && query.trim().length > 0;

  function choose(hit: SearchHit) {
    setQuery("");
    setOpen(false);
    if (hit.kind === "lesson") onLesson(hit.id);
    else onTerm(hit.id);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && hits.length) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % hits.length);
    } else if (event.key === "ArrowUp" && hits.length) {
      event.preventDefault();
      setActive((i) => (i - 1 + hits.length) % hits.length);
    } else if (event.key === "Enter" && showList && hits[active]) {
      event.preventDefault();
      choose(hits[active]);
    } else if (event.key === "Escape") {
      if (showList) setOpen(false);
      else setQuery("");
    }
  }

  return (
    <div className="ac-search">
      <Search aria-hidden="true" className="ac-search-ic" />
      <input
        type="text"
        role="combobox"
        aria-label={copy.searchLabel}
        aria-autocomplete="list"
        aria-expanded={showList && hits.length > 0}
        aria-controls={listId}
        aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={copy.search}
        autoComplete="off"
        spellCheck={false}
      />
      {query ? (
        <button
          type="button"
          onClick={() => setQuery("")}
          aria-label={copy.searchClear}
          className="ac-search-clear"
        >
          <X aria-hidden="true" />
        </button>
      ) : null}

      <div className="ac-search-pop" hidden={!showList}>
        <p className="ac-search-status" role="status">
          {showList ? (hits.length ? copy.searchCount(hits.length) : copy.searchEmpty) : ""}
        </p>
        <ul id={listId} role="listbox" aria-label={copy.searchLabel}>
          {showList
            ? hits.map((hit, i) => {
                const Icon = hit.kind === "lesson" ? GraduationCap : BookA;
                return (
                  <li
                    key={`${hit.kind}-${hit.id}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    // Keep focus in the field so the blur handler doesn't close the list first.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(hit)}
                    onMouseMove={() => setActive(i)}
                    className={cn("ac-hit", i === active && "is-active")}
                  >
                    <Icon aria-hidden="true" className="ac-hit-ic" />
                    <span className="ac-hit-text">
                      <span className="ac-hit-title">
                        {hit.title}
                        <span className="ac-hit-kind">{hit.kind === "lesson" ? copy.hitLesson : copy.hitTerm}</span>
                      </span>
                      <span className="ac-hit-snippet">{hit.snippet}</span>
                    </span>
                  </li>
                );
              })
            : null}
        </ul>
      </div>
    </div>
  );
}
