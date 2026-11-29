"use client";

import { Check } from "lucide-react";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { cn } from "@/lib/utils/cn";

export type PosImportStepId = 1 | 2 | 3 | 4;

const STEPS: Array<{ id: Exclude<PosImportStepId, 4>; label: string }> = [
  { id: 1, label: t.stepUpload },
  { id: 2, label: t.stepMatch },
  { id: 3, label: t.stepReview },
];

export type PosImportStepperProps = {
  current: PosImportStepId;
  className?: string;
};

export function PosImportStepper({ current, className }: PosImportStepperProps) {
  return (
    <ol
      aria-label={t.stepsAria}
      className={cn(
        "flex flex-wrap items-center gap-2 sm:gap-3",
        className,
      )}
    >
      {STEPS.map((step, index) => {
        const done = step.id < current;
        const active = step.id === current;
        return (
          <li key={step.id} className="flex items-center gap-2 sm:gap-3">
            {index > 0 ? (
              <span
                aria-hidden="true"
                className="hidden h-px w-6 bg-border-strong sm:block"
              />
            ) : null}
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-ui-sm font-medium",
                active && "border-accent bg-accent/10 text-text",
                done && "border-border bg-surface-2 text-text-2",
                !active && !done && "border-border bg-surface text-text-3",
              )}
              aria-current={active ? "step" : undefined}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-ui-xs font-semibold",
                  active && "bg-accent text-text-on-accent",
                  done && "bg-success/20 text-success",
                  !active && !done && "bg-surface-3 text-text-3",
                )}
                aria-hidden="true"
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : step.id}
              </span>
              <span>{step.label}</span>
              {done ? (
                <span className="sr-only">{t.stepDone}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
