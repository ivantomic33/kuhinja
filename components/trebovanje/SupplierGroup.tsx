"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { pluralSr } from "@/lib/i18n/plural";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { approxDin } from "./approx";

/** Collapsible supplier card: sticky header with a tri-state group checkbox, item count and subtotal. */
export function SupplierGroup({ id, name, count, subtotal, selectable, selectedCount, onToggleAll, children }: {
  id: string;
  name: string;
  count: number;
  subtotal: number;
  selectable: boolean;
  selectedCount: number;
  onToggleAll: (on: boolean) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const checkRef = useRef<HTMLInputElement>(null);
  const all = count > 0 && selectedCount === count;
  const some = selectedCount > 0 && !all;
  const headId = `${id}-h`;
  const bodyId = `${id}-b`;

  useEffect(() => {
    if (checkRef.current) checkRef.current.indeterminate = some;
  }, [some]);

  return (
    <section className="treb-g" aria-labelledby={headId} data-open={open || undefined}>
      <header className="treb-g-head">
        {selectable ? (
          <label className="treb-i-check print:hidden">
            <input
              ref={checkRef}
              type="checkbox"
              className="treb-check"
              aria-label={t.selectGroup.replace("{name}", name)}
              checked={all}
              onChange={() => onToggleAll(!all)}
            />
          </label>
        ) : null}
        {/* Disclosure pattern: the heading wraps the toggle button (a heading may not sit inside a button). */}
        <h3 className="treb-g-title">
          <button
            type="button"
            className="treb-g-toggle focus-ring"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((v) => !v)}
          >
            <span id={headId} className="treb-g-name">{name}</span>
            <span className="treb-g-meta tabular-nums">
              {count} {pluralSr(count, ...t.stavka)} · {approxDin(subtotal)}
            </span>
            <ChevronDown className="treb-g-chev size-4 print:hidden" aria-hidden="true" />
          </button>
        </h3>
      </header>
      <ul id={bodyId} className="treb-g-body" hidden={!open}>
        {children}
      </ul>
    </section>
  );
}
