"use client";

import { Check, Lock, Timer } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { shiftPageSr as S } from "@/lib/i18n/people-pages";
import type { ChecklistItemInput } from "@/lib/schemas/domain";
import { cn } from "@/lib/utils/cn";
import { Tooltip } from "@/components/ui/Tooltip";

export type ChecklistItemRowProps = {
  item: ChecklistItemInput;
  checked: boolean;
  /** HH:mm of shift_checklist_items.checked_at (§0.5 #3, D3); never a name. */
  checkedTime?: string;
  timerActive: boolean;
  timerLocked: boolean;
  onToggle: (itemId: string) => void;
  onStartTimer: (itemId: string) => void;
};

/** Smena item (§9.5): 44px checkbox, label, optional "{minutes} min" + timer, time when done. */
export function ChecklistItemRow({
  item,
  checked,
  checkedTime,
  timerActive,
  timerLocked,
  onToggle,
  onStartTimer,
}: ChecklistItemRowProps) {
  const hasTimer = typeof item.minutes === "number" && item.minutes > 0;

  return (
    <li className={cn("sh-item", checked && "done")}>
      <button
        type="button"
        onClick={() => onToggle(item.id)}
        aria-pressed={checked}
        aria-label={item.label}
        className="sh-check focus-ring"
      >
        <span className="sh-box" aria-hidden="true">{checked ? <Check className="size-4" strokeWidth={3} /> : null}</span>
      </button>
      <span className="sh-text">
        <b>{item.label}</b>
        {hasTimer ? <small>{S.minutes.replace("{n}", String(item.minutes))}</small> : null}
      </span>
      {hasTimer && !checked ? (
        timerLocked && !timerActive ? (
          <Tooltip content={sr.shift.lockedTimersHint}>
            <span className="sh-timer locked" role="status" tabIndex={0} aria-label={sr.shift.lockedTimersHint}>
              <Lock className="size-4" aria-hidden="true" />
            </span>
          </Tooltip>
        ) : (
          <button
            type="button"
            className="sh-timer focus-ring"
            disabled={timerActive}
            onClick={() => onStartTimer(item.id)}
            aria-label={`${timerActive ? sr.shift.timerRunning : sr.shift.startTimer}: ${item.label}`}
          >
            <Timer className="size-4" aria-hidden="true" />
            <span className="sh-timer-label">{timerActive ? sr.shift.timerRunning : sr.shift.startTimer}</span>
          </button>
        )
      ) : null}
      {checked && checkedTime ? <span className="sh-time">{checkedTime}</span> : null}
    </li>
  );
}
