"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { adminSearchAction } from "@/lib/admin/insight-actions";
import { EMPTY_SEARCH, SEARCH_GROUP_LABEL, searchItems, searchQuery, type SearchResults } from "@/lib/admin/insight-filters";
import { Tooltip } from "@/components/ui/Tooltip";
import { Kbd, KbdGroup } from "@/components/ui/Kbd";

/**
 * Global admin search (Ctrl/Cmd+K): email, name, venue, ticket subject or
 * id prefix, Paddle customer/subscription id. Enter opens the selected hit.
 */
export function AdminSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY_SEARCH);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [host, setHost] = useState<Element | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const items = useMemo(() => searchItems(results), [results]);
  const query = searchQuery(q);

  useEffect(() => {
    setHost(document.querySelector(".adm-root") ?? document.body);
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const id = ++seq.current;
    if (!query) {
      setResults(EMPTY_SEARCH);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const result = await adminSearchAction({ q: query });
      if (id !== seq.current) return;
      setLoading(false);
      if ("error" in result && result.error) {
        setError(result.error.message);
        setResults(EMPTY_SEARCH);
      } else if ("data" in result) {
        setError(null);
        setResults(result.data);
      }
      setActive(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  function close() {
    setOpen(false);
    setQ("");
  }

  function go(href: string) {
    close();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault();
      go(items[active].href);
    }
  }

  const trigger = (
    <Tooltip content={<>Pretraga<KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup></>} side="bottom">
      <button type="button" className="gs-trigger" onClick={() => setOpen(true)} aria-label="Pretraga (Ctrl+K)">
        <AdminIcon name="search" />
        <span className="hide-m">Pretraga</span>
        <KbdGroup className="hide-m"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup>
      </button>
    </Tooltip>
  );

  if (!open || !host) return trigger;

  let lastGroup = "";
  return (
    <>
      {trigger}
      {createPortal(
        <div className="gs-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className="gs-box" role="dialog" aria-modal="true" aria-label="Globalna pretraga" onKeyDown={onKeyDown}>
            <input
              ref={inputRef}
              className="input"
              type="search"
              role="combobox"
              aria-expanded={items.length > 0}
              aria-controls="gs-results"
              aria-activedescendant={items[active] ? `gs-${items[active].key}` : undefined}
              placeholder="Email, ime, lokal, tiket, ctm_… ili sub_…"
              maxLength={100}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="gs-results" id="gs-results" role="listbox">
              {!query ? <p className="gs-hint">Upiši bar 2 znaka. ↑↓ za izbor, Enter otvara, Esc zatvara.</p> : null}
              {query && loading && items.length === 0 ? <p className="gs-hint">Tražim…</p> : null}
              {query && !loading && !error && items.length === 0 ? <p className="gs-hint">Nema rezultata za „{query}“.</p> : null}
              {error ? (
                <p className="gs-hint form-error" role="alert">
                  {error}
                </p>
              ) : null}
              {items.map((item, i) => {
                const header = item.group !== lastGroup ? SEARCH_GROUP_LABEL[item.group] : null;
                lastGroup = item.group;
                return (
                  <div key={item.key}>
                    {header ? <div className="gs-group">{header}</div> : null}
                    <a
                      id={`gs-${item.key}`}
                      role="option"
                      aria-selected={i === active}
                      className="gs-item"
                      href={item.href}
                      onMouseEnter={() => setActive(i)}
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        go(item.href);
                      }}
                    >
                      <span>{item.title}</span>
                      {item.sub ? <small>{item.sub}</small> : null}
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        host,
      )}
    </>
  );
}
