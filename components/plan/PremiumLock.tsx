"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { appShellSr } from "@/lib/i18n/app-shell";
import { planDisplayName, type PlanId } from "@/lib/plan/entitlements";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

export type PremiumLockProps = {
  /** When true, blur children and show unlock CTA */
  locked: boolean;
  children: ReactNode;
  onUnlock: () => void;
  className?: string;
  /** Optional short label above the button */
  label?: string;
};

/**
 * Blurred preview + single unlock button for premium features.
 */
export function PremiumLock({
  locked,
  children,
  onUnlock,
  className,
  label = sr.premium.lockedFeature,
}: PremiumLockProps) {
  if (!locked) {
    return <>{children}</>;
  }

  return (
    <div className={cn("relative min-h-40 overflow-hidden rounded-[var(--radius-card)]", className)}>
      <div
        className="pointer-events-none select-none opacity-[0.42] saturate-0 blur-[3px]"
        aria-hidden="true"
        inert
      >
        {children}
      </div>

      <div
        className={cn(
          "absolute inset-0 z-10 flex flex-col items-center justify-center gap-2",
          "bg-background/40 px-2 backdrop-blur-[2px]"
        )}
      >
        <p className="text-center text-sm font-medium text-text">{label}</p>
        <PrimaryButton
          type="button"
          onClick={onUnlock}
          leftIcon={<Lock className="size-5" aria-hidden="true" />}
        >
          {sr.premium.unlock}
        </PrimaryButton>
      </div>
    </div>
  );
}

export type LockPanelProps = {
  title: string;
  text: string;
  /** 2–3 check bullets. */
  bullets?: string[];
  unlockPlan: PlanId;
  href?: string;
  /** Grey, non-interactive preview (visitor's own data or neutral placeholder rows). */
  preview?: ReactNode;
  className?: string;
};

/**
 * Fully locked page (§3): lock-panel card next to a grey, desaturated,
 * non-interactive preview. Same primitive as PremiumLock, page-level variant.
 */
export function LockPanel({
  title,
  text,
  bullets = [],
  unlockPlan,
  href = "/premium/ponuda",
  preview,
  className,
}: LockPanelProps) {
  return (
    <section className={cn("tp-card tp-lockpage", className)}>
      <div className="tp-lockpage-text">
        <LockChip plan={unlockPlan} />
        <h2>{title}</h2>
        <p>{text}</p>
        {bullets.length ? (
          <ul>
            {bullets.map((bullet) => (
              <li key={bullet}><Check className="size-4" aria-hidden="true" />{bullet}</li>
            ))}
          </ul>
        ) : null}
        <Link
          href={href}
          className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-border-strong px-4 font-semibold text-text no-underline hover:bg-surface-2"
        >
          {appShellSr.unlockWith.replace("{plan}", planDisplayName(unlockPlan))}
        </Link>
      </div>
      {preview ? (
        <div className="tp-lockpage-preview" aria-hidden="true" inert>
          {preview}
        </div>
      ) : null}
    </section>
  );
}

/** Grey placeholder table for a lock-panel preview: real column labels, no sample data. */
export function LockGhostTable({ columns, rows = 5 }: { columns: readonly string[]; rows?: number }) {
  return (
    <table className="tp-ghost-table">
      <thead>
        <tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, row) => (
          <tr key={row}>
            {columns.map((label, col) => (
              <td key={label}><span style={{ width: col === 0 ? `${70 - ((row * 13) % 30)}%` : "56%" }} /></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
