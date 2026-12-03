"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useFloating } from "./floating";
import "./ui-kit.css";

/* Dates are plain "YYYY-MM-DD" strings (what <input type="date"> used to give us).
   Internally they are UTC midnights so time zones and DST never shift a day. */

const DAY = 86_400_000;
const WEEKDAYS = ["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"];
const WEEKDAY_NAMES = ["ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota", "nedelja"];
const monthFmt = new Intl.DateTimeFormat("sr-Latn", { month: "long", year: "numeric", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("sr-Latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("sr-Latn", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function parseIso(value: string | undefined | null): number | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(t) ? null : t;
}

function toIso(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

function todayIso(): string {
  const now = new Date();
  return toIso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function monthStart(t: number): number {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function addMonths(t: number, n: number): number {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last));
}

/** Monday-first weekday index, 0..6. */
function weekday(t: number): number {
  return (new Date(t).getUTCDay() + 6) % 7;
}

export function formatDateSr(value: string, variant: "short" | "long" = "short"): string {
  const t = parseIso(value);
  return t == null ? "" : (variant === "long" ? longFmt : shortFmt).format(t);
}

export type CalendarProps = {
  /** Selected day, "YYYY-MM-DD" or "". */
  value: string;
  onSelect: (value: string) => void;
  min?: string;
  max?: string;
  /** Move focus to the selected (or today's) day on mount. */
  autoFocus?: boolean;
  className?: string;
  /** Show "Danas" / "Obriši" shortcuts under the grid. */
  footer?: boolean;
  onClear?: () => void;
};

/**
 * Month grid, shaped after shadcn/ui `calendar`: Monday first, Serbian labels,
 * WAI-ARIA date-grid keys (arrows, Home/End, PageUp/PageDown, Shift+Page for years).
 */
export function Calendar({ value, onSelect, min, max, autoFocus = false, className, footer = true, onClear }: CalendarProps) {
  const titleId = useId();
  const today = todayIso();
  const minT = parseIso(min);
  const maxT = parseIso(max);
  const selectedT = parseIso(value);
  const clamp = (t: number) => Math.min(maxT ?? t, Math.max(minT ?? t, t));
  const [focusT, setFocusT] = useState(() => clamp(selectedT ?? parseIso(today)!));
  const [month, setMonth] = useState(() => monthStart(focusT));
  const gridRef = useRef<HTMLTableElement | null>(null);
  const moveFocus = useRef(autoFocus);

  // Follow outside value changes (e.g. a preset button picked a new range).
  useEffect(() => {
    if (selectedT == null) return;
    setFocusT(selectedT);
    setMonth(monthStart(selectedT));
  }, [selectedT]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toIso(focusT)}"]`)?.focus();
  }, [focusT, month]);

  const weeks = useMemo(() => {
    const first = month - weekday(month) * DAY;
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => first + (w * 7 + d) * DAY));
  }, [month]);

  const disabled = (t: number) => (minT != null && t < minT) || (maxT != null && t > maxT);

  function go(t: number) {
    const next = clamp(t);
    moveFocus.current = true;
    setFocusT(next);
    if (monthStart(next) !== month) setMonth(monthStart(next));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    const keys: Record<string, () => number> = {
      ArrowLeft: () => focusT - DAY,
      ArrowRight: () => focusT + DAY,
      ArrowUp: () => focusT - 7 * DAY,
      ArrowDown: () => focusT + 7 * DAY,
      Home: () => focusT - weekday(focusT) * DAY,
      End: () => focusT + (6 - weekday(focusT)) * DAY,
      PageUp: () => addMonths(focusT, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focusT, event.shiftKey ? 12 : 1),
    };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    go(next());
  }

  const prevMonth = addMonths(month, -1);
  const nextMonth = addMonths(month, 1);
  const prevDisabled = minT != null && month - DAY < minT;
  const nextDisabled = maxT != null && nextMonth > maxT;

  return (
    <div data-slot="calendar" className={cn("ui-calendar", className)}>
      <div className="ui-calendar-head">
        <button type="button" className="ui-calendar-nav focus-ring" aria-label="Prethodni mesec" disabled={prevDisabled}
          onClick={() => { setMonth(prevMonth); setFocusT(clamp(addMonths(focusT, -1))); }}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <span id={titleId} className="ui-calendar-title" aria-live="polite">{monthFmt.format(month)}</span>
        <button type="button" className="ui-calendar-nav focus-ring" aria-label="Sledeći mesec" disabled={nextDisabled}
          onClick={() => { setMonth(nextMonth); setFocusT(clamp(addMonths(focusT, 1))); }}>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <table ref={gridRef} role="grid" aria-labelledby={titleId} className="ui-calendar-grid" onKeyDown={handleKeyDown}>
        <thead>
          <tr>
            {WEEKDAYS.map((label, i) => <th key={label} scope="col" abbr={WEEKDAY_NAMES[i]}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((t) => {
                const iso = toIso(t);
                const isSelected = t === selectedT;
                return (
                  <td key={t} role="gridcell" aria-selected={isSelected}>
                    <button
                      type="button"
                      data-day={iso}
                      data-outside={monthStart(t) !== month || undefined}
                      data-today={iso === today || undefined}
                      aria-pressed={isSelected}
                      aria-label={longFmt.format(t)}
                      aria-current={iso === today ? "date" : undefined}
                      tabIndex={t === focusT ? 0 : -1}
                      disabled={disabled(t)}
                      className="ui-calendar-day focus-ring"
                      onClick={() => { setFocusT(t); onSelect(iso); }}
                    >
                      {new Date(t).getUTCDate()}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {footer ? (
        <div className="ui-calendar-foot">
          <button type="button" className="ui-calendar-link focus-ring" disabled={disabled(parseIso(today)!)} onClick={() => onSelect(today)}>
            Danas
          </button>
          {onClear && value ? (
            <button type="button" className="ui-calendar-link focus-ring" onClick={onClear}>Obriši</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export type DatePickerProps = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Submit the value with a form under this name. */
  name?: string;
  /** Allow emptying the field from the calendar footer. */
  clearable?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

/** Date field, shaped after shadcn/ui `date-picker`: a button showing the date + a Calendar in a popover. */
export function DatePicker({
  id,
  value,
  onValueChange,
  min,
  max,
  placeholder = "Izaberi datum",
  disabled,
  name,
  clearable = false,
  className,
  ...aria
}: DatePickerProps) {
  const autoId = useId();
  const popId = `${autoId}-pop`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  useFloating(open, triggerRef, popRef, { side: "bottom", align: "start", offset: 6 });

  useEffect(() => {
    const el = popRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      const next = (event as ToggleEvent).newState === "open";
      setOpen(next);
      if (!next && (el.contains(document.activeElement) || document.activeElement === document.body)) triggerRef.current?.focus();
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);

  function commit(next: string) {
    onValueChange(next);
    popRef.current?.hidePopover();
  }

  const label = formatDateSr(value);
  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        popoverTarget={popId}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popId}
        disabled={disabled}
        data-empty={!label || undefined}
        className={cn("ui-date-trigger", className)}
        {...aria}
      >
        <CalendarDays aria-hidden="true" />
        <span>{label || placeholder}</span>
      </button>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <div
        ref={popRef}
        id={popId}
        popover="auto"
        role="dialog"
        aria-label={aria["aria-label"] ?? placeholder}
        className="ui-pop ui-surface ui-date-pop"
        // The picker often sits inside a <label>: clicks on non-buttons must not re-activate the trigger.
        onClick={(event) => {
          if (!(event.target as Element).closest("button")) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation(); // close only the calendar, not the surrounding sheet/dialog
          popRef.current?.hidePopover();
        }}
      >
        {open ? (
          <Calendar
            value={value}
            min={min}
            max={max}
            autoFocus
            onSelect={commit}
            onClear={clearable ? () => commit("") : undefined}
          />
        ) : null}
      </div>
    </>
  );
}
