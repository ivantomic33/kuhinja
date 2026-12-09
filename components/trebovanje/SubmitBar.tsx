"use client";

import type { ReactNode } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { pluralSr } from "@/lib/i18n/plural";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { approxDin } from "./approx";

/** Sticky bottom bar: "Izabrano: X stavki · ≈ Y din" + the one primary action. Sits above the mobile bottom nav. */
export function SubmitBar({ label, count, total, hint, actionLabel, actionIcon, onAction, disabled, loading }: {
  label: string;
  count: number;
  total: number;
  hint?: string;
  actionLabel: string;
  actionIcon: ReactNode;
  onAction: () => void;
  disabled: boolean;
  loading?: boolean;
}) {
  return (
    <div className="treb-bar print:hidden" role="region" aria-label={actionLabel}>
      <div className="treb-bar-sum">
        <p aria-live="polite" className="tabular-nums">
          <span className="text-text-2">{label}:</span>{" "}
          <strong>{count} {pluralSr(count, ...t.stavka)}</strong>
          <span className="text-text-3"> · </span>
          <strong>{approxDin(total)}</strong>
        </p>
        {hint ? <p className="treb-bar-hint">{hint}</p> : null}
      </div>
      <PrimaryButton leftIcon={actionIcon} onClick={onAction} disabled={disabled} loading={loading} className="treb-bar-cta">
        {actionLabel}
      </PrimaryButton>
    </div>
  );
}
