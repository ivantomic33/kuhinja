"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  ChefHat,
  Package,
  UserPlus,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

const copy = sr.onboarding.guide;
const S = copy.stepper;
const STEP_ICONS: LucideIcon[] = [UserPlus, Wheat, ChefHat, Calculator, Package];
const pad = (n: number) => String(n).padStart(2, "0");

/** `#korak-3` → 2; anything else → null. */
function stepFromHash(hash: string, total: number) {
  const match = /^#korak-(\d+)$/.exec(hash);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= total ? n - 1 : null;
}

/**
 * Getting-started steps as a tabbed stepper: a progress rail with one tab per
 * step and a single detail panel. Every panel is in the HTML (inactive ones
 * are `hidden`), so the content stays crawlable and readable without JS.
 * `#korak-N` links from the overview card select the matching step.
 */
export function OnboardingStepper() {
  const steps = copy.steps;
  const total = steps.length;
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const select = useCallback(
    (index: number, focus = false) => {
      const next = Math.max(0, Math.min(total - 1, index));
      setActive(next);
      if (focus) tabRefs.current[next]?.focus();
    },
    [total],
  );

  useEffect(() => {
    function syncFromHash() {
      const index = stepFromHash(window.location.hash, total);
      if (index === null) return;
      setActive(index);
      rootRef.current?.scrollIntoView({ block: "start" });
    }
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [total]);

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: total - 1,
    };
    const target = keys[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select((target + total) % total, true);
  }

  const progress = total > 1 ? (active / (total - 1)) * 100 : 100;

  return (
    <div ref={rootRef} className="scroll-mt-24">
      {/* Anchor targets for the overview card's #korak-N links. */}
      {steps.map((step, index) => (
        <span key={step.title} id={`korak-${index + 1}`} className="block scroll-mt-24" aria-hidden="true" />
      ))}

      <div className="relative">
        <span aria-hidden="true" className="absolute inset-x-[10%] top-5 h-0.5 rounded-full bg-border" />
        <span
          aria-hidden="true"
          className="tp-stepper-progress absolute left-[10%] top-5 h-0.5 rounded-full bg-accent"
          style={{ width: `${progress * 0.8}%` }}
        />
        <div role="tablist" aria-label={S.listLabel} className="relative grid grid-cols-5">
          {steps.map((step, index) => {
            const Icon = STEP_ICONS[index] ?? BookOpen;
            const done = index < active;
            const current = index === active;
            return (
              <button
                key={step.title}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${index}`}
                aria-selected={current}
                aria-controls={`${baseId}-panel-${index}`}
                tabIndex={current ? 0 : -1}
                onClick={() => select(index)}
                onKeyDown={(event) => onTabKey(event, index)}
                className="focus-ring group flex min-w-0 flex-col items-center gap-2 rounded-lg pb-1 text-center"
              >
                <span
                  className={cn(
                    "tp-stepper-dot relative grid size-10 place-items-center rounded-full border-2 bg-surface transition-colors duration-200",
                    current && "border-accent text-accent",
                    done && "border-accent bg-accent text-on-accent",
                    !current && !done && "border-border-strong text-text-3 group-hover:border-[var(--accent-line)] group-hover:text-text-2",
                  )}
                >
                  {done ? <Check className="size-4" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
                </span>
                <span className="hidden font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3 sm:block">
                  {pad(index + 1)}
                </span>
                <span
                  className={cn(
                    "hidden text-balance text-xs font-medium leading-snug sm:block",
                    current ? "text-text" : "text-text-2",
                  )}
                >
                  {step.title}
                </span>
                <span className="sr-only sm:hidden">{step.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {steps.map((step, index) => {
        const Icon = STEP_ICONS[index] ?? BookOpen;
        const current = index === active;
        const last = index === total - 1;
        return (
          <section
            key={step.title}
            role="tabpanel"
            id={`${baseId}-panel-${index}`}
            aria-labelledby={`${baseId}-tab-${index}`}
            hidden={!current}
            tabIndex={0}
            className="tp-stepper-panel focus-ring mt-8 grid gap-6 rounded-2xl border border-border bg-surface p-6 sm:p-8 lg:grid-cols-[9rem_1fr_auto] lg:items-start lg:gap-10"
          >
            <p
              className="text-[clamp(3rem,6vw,4.5rem)] font-semibold leading-none tracking-tighter text-[var(--accent-line)] tabular-nums"
              aria-hidden="true"
            >
              {pad(index + 1)}
            </p>
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">
                {S.progress(index + 1, total)}
              </p>
              <div className="mt-2 flex items-center gap-3">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--accent-soft-strong)] text-accent">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <h3 className="text-lg font-semibold text-text">{step.title}</h3>
              </div>
              <ul className="mt-4 flex flex-col gap-2">
                {step.body.map((sentence) => (
                  <li key={sentence} className="flex gap-3 text-sm leading-relaxed text-text-2 sm:text-base">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    {sentence}
                  </li>
                ))}
              </ul>
              <Link
                href={step.href}
                prefetch={false}
                className="focus-ring mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:border-[var(--accent-line)] hover:text-accent"
              >
                {step.linkLabel}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="flex gap-2 lg:flex-col">
              <button
                type="button"
                onClick={() => select(index - 1, true)}
                disabled={index === 0}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-text-2 transition-colors hover:text-text disabled:pointer-events-none disabled:opacity-40"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {S.prev}
              </button>
              {last ? (
                <p className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent-soft-strong)] px-4 text-sm font-semibold text-accent">
                  <Check className="size-4" aria-hidden="true" />
                  {S.done}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => select(index + 1, true)}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90"
                >
                  {S.next}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
