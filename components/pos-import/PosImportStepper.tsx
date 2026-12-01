"use client";

import { Check } from "lucide-react";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { cn } from "@/lib/utils/cn";

export type PosImportStepId = 1 | 2 | 3 | 4;

const STEPS: Array<{ id: Exclude<PosImportStepId, 4>; label: string; sub: string }> = [
  { id: 1, label: t.stepUpload, sub: t.stepUploadSub },
  { id: 2, label: t.stepMatch, sub: t.stepMatchSub },
  { id: 3, label: t.stepReview, sub: t.stepReviewSub },
];

export type PosImportStepperProps = {
  current: PosImportStepId;
  className?: string;
};

export function PosImportStepper({ current, className }: PosImportStepperProps) {
  return (
    <ol
      aria-label={t.stepsAria}
      className={cn("grid grid-cols-3 gap-2 sm:gap-3", className)}
    >
      {STEPS.map((step) => {
        const done = step.id < current;
        const active = step.id === current;
        return (
          <li
            key={step.id}
            className={cn(
              "flex min-h-11 min-w-0 items-center gap-3 rounded-[12px] border px-3 py-2 sm:px-3.5 sm:py-2.5",
              active ? "border-border-strong bg-surface-2 text-text" : "border-border bg-surface text-text-2",
            )}
            aria-current={active ? "step" : undefined}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-[7px] text-ui-xs font-semibold",
                active && "bg-text text-bg",
                done && "bg-success/20 text-success",
                !active && !done && "bg-surface-3 text-text-2",
              )}
              aria-hidden="true"
            >
              {done ? <Check className="size-3.5" strokeWidth={3} /> : step.id}
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-ui-sm font-semibold">{step.label}</span>
              <small className="hidden truncate text-ui-xs font-normal text-text-3 sm:block">{step.sub}</small>
            </span>
            {done ? <span className="sr-only">{t.stepDone}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
