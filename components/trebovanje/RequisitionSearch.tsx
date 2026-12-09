"use client";

import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { Kbd } from "@/components/ui/Kbd";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

/** Search with a clear (×) button; "/" anywhere on the page focuses it, Escape clears it. */
export function RequisitionSearch({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="treb-search field-input">
      <Search className="size-4 shrink-0 text-text-3" aria-hidden="true" />
      <label className="sr-only" htmlFor="treb-search">{t.search}</label>
      <input
        ref={ref}
        id="treb-search"
        type="search"
        value={value}
        placeholder={t.search}
        aria-keyshortcuts="/"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
      />
      {value ? (
        <button
          type="button"
          className="treb-search-clear focus-ring"
          aria-label={t.searchClear}
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : (
        <Kbd className="treb-search-kbd" title={t.searchShortcut}>/</Kbd>
      )}
    </div>
  );
}
