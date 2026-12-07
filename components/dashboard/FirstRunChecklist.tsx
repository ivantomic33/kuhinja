"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { BentoCard } from "@/components/ui/BentoCard";
import { MotionCard } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils/cn";
import * as sr from "@/lib/i18n/sr";

export type FirstRunChecklistStep = {
  id: string;
  title: string;
  hint: string;
  href: string;
  done: boolean;
};

export type FirstRunChecklistProps = {
  steps: FirstRunChecklistStep[];
  onDismiss?: () => void;
};

const DISMISS_KEY = "treuplate:onboarding-dismissed";

export function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed() {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* ignore blocked storage */
  }
}

export function FirstRunChecklist({ steps, onDismiss }: FirstRunChecklistProps) {
  const copy = sr.onboarding.checklist;
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(readDismissed());
    setReady(true);
  }, []);

  const doneCount = useMemo(
    () => steps.reduce((count, step) => count + (step.done ? 1 : 0), 0),
    [steps],
  );
  const total = steps.length;
  const allDone = total > 0 && doneCount === total;
  const progress = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  if (!ready || dismissed || allDone || total === 0) return null;

  function dismiss() {
    writeDismissed();
    setDismissed(true);
    onDismiss?.();
  }

  const nextIndex = steps.findIndex((step) => !step.done);
  const ringRadius = 18;
  const ringLength = 2 * Math.PI * ringRadius;

  return (
    <MotionCard as="div" className="rounded-[var(--radius-card)]">
      <BentoCard
        dense
        header={
          <div className="flex w-full items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                aria-label={copy.progress(doneCount, total)}
                className="relative grid size-12 shrink-0 place-items-center"
              >
                <svg viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                  <circle cx="22" cy="22" r={ringRadius} fill="none" strokeWidth="4" className="stroke-surface-3" />
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={ringLength}
                    opacity={progress === 0 ? 0 : 1}
                    strokeDashoffset={ringLength * (1 - progress / 100)}
                    className="stroke-accent motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500"
                  />
                </svg>
                <span className="text-xs font-semibold tabular-nums text-text" aria-hidden="true">
                  {doneCount}/{total}
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-text">{copy.title}</h2>
                <p className="mt-0.5 text-sm text-text-2">{copy.progress(doneCount, total)}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label={copy.dismissAria}
              className={cn(
                "focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)]",
                "text-muted hover:bg-surface-2 hover:text-text",
              )}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        }
      >
        <ol className="grid gap-1">
          {steps.map((step, index) => {
            const status = step.done ? copy.doneSr : copy.todoSr;
            const isNext = index === nextIndex;
            const isLast = index === steps.length - 1;
            return (
              <li key={step.id} className="relative">
                {isLast ? null : (
                  // Connector runs from this bubble's bottom to the next bubble's top.
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute left-[26px] top-[44px] -bottom-[14px] w-0.5 rounded-full",
                      step.done ? "bg-[var(--success-line)]" : "bg-surface-3",
                    )}
                  />
                )}
                <Link
                  href={step.href}
                  aria-current={isNext ? "step" : undefined}
                  className={cn(
                    "focus-ring group relative flex min-h-11 items-start gap-3 rounded-lg border px-3 py-3",
                    "motion-safe:transition-colors",
                    isNext
                      ? "border-[var(--accent-line)] bg-[var(--accent-soft-faint)] hover:bg-[var(--accent-wash)]"
                      : "border-transparent hover:border-[var(--line)] hover:bg-surface-2",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      step.done && "bg-[var(--success-soft)] text-success ring-1 ring-[var(--success-line)]",
                      isNext && "bg-accent text-accent-ink shadow-[0_0_0_4px_var(--accent-soft)]",
                      !step.done && !isNext && "bg-surface-2 text-text-2 ring-1 ring-surface-3",
                    )}
                  >
                    {step.done ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cn("font-semibold", step.done ? "text-text-2" : "text-text")}>
                        {step.title}
                      </span>
                      <span className="sr-only">{status}</span>
                      {isNext ? (
                        <span className="rounded-full bg-[var(--accent-soft-strong)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
                          {copy.nextLabel}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-text-2">{step.hint}</span>
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 size-4 shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5",
                      isNext ? "text-accent" : "text-text-3 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                    )}
                  />
                </Link>
              </li>
            );
          })}
        </ol>
      </BentoCard>
    </MotionCard>
  );
}
