"use client";

import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Badge } from "@/components/ui/Badge";
import { stockSr as t } from "@/lib/i18n/stock";
import { formatQty } from "@/lib/stock/math";
import { fetchVariance } from "@/lib/stock/read";
import type { VarianceResult } from "@/lib/stock/variance";
import { formatMoney, formatPercent, formatShortDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export type VarianceSheetProps = {
  open: boolean;
  onClose: () => void;
  venueId: string;
  onOpenHistory: (ingredientId: string) => void;
};

function causeText(row: VarianceResult): string {
  return row.cause === "portion" ? t.varianceCause.portion(row.repeats) : t.varianceCause[row.cause];
}

const signed = (value: string, n: number) => `${n > 0 ? "+" : ""}${value}`;

export function VarianceSheet({ open, onClose, venueId, onOpenHistory }: VarianceSheetProps) {
  const [rows, setRows] = useState<VarianceResult[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open || !venueId) return;
    let cancelled = false;
    setRows(null);
    setError(false);
    fetchVariance(venueId)
      .then((next) => { if (!cancelled) setRows(next); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, venueId]);

  const flagged = rows?.filter((row) => row.level !== "ok") ?? [];
  const loss = flagged.reduce((sum, row) => sum + Math.max(row.value, 0), 0);

  return (
    <BottomSheet open={open} onClose={onClose} title={t.varianceTitle} description={t.varianceSub} size="lg">
      {error ? (
        <p role="alert" className="text-sm text-danger">{t.loadError}</p>
      ) : rows === null ? (
        <p className="text-sm text-text-2">…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-text-2">{t.varianceEmpty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div role="status" className="flex flex-wrap items-center justify-between gap-2">
            <p className={cn("text-sm font-medium", flagged.length > 0 ? "text-danger" : "text-success")}>
              {flagged.length > 0 ? t.varianceFlagged(flagged.length) : t.varianceAllOk}
            </p>
            {loss > 0 ? (
              <p className="text-sm text-text-2">
                {t.varianceLoss}: <b className="tabular-nums text-danger">−{formatMoney(loss)} {t.din}</b>
              </p>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-ui-xs text-text-3">
                  <th className="px-2 py-2 font-medium">{t.colIngredient}</th>
                  <th className="px-2 py-2 font-medium">{t.varianceColExpected}</th>
                  <th className="px-2 py-2 font-medium">{t.varianceColActual}</th>
                  <th className="px-2 py-2 font-medium">{t.varianceColGap}</th>
                  <th className="px-2 py-2 font-medium">{t.varianceColCause}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  // Stock perspective: manjak je negativan.
                  const delta = -row.gap;
                  return (
                    <tr key={row.ingredientId} className="border-b border-border/70 hover:bg-surface-2 motion-safe:transition-colors motion-safe:duration-150">
                      <th scope="row" className="px-2 py-3 font-medium text-text">
                        <button type="button" className="focus-ring text-left hover:underline" onClick={() => onOpenHistory(row.ingredientId)}>
                          {row.name}
                        </button>
                        <span className="block text-ui-xs font-normal text-text-3">{formatShortDate(row.countedAt)}</span>
                      </th>
                      <td className="px-2 py-3 tabular-nums text-text-2">{formatQty(row.expected)} {row.unit}</td>
                      <td className="px-2 py-3 tabular-nums text-text-2">{formatQty(row.expected + row.gap)} {row.unit}</td>
                      <td className={cn("px-2 py-3 tabular-nums font-medium", row.level !== "ok" && (delta < 0 ? "text-danger" : "text-warning"))}>
                        {signed(formatQty(delta), delta)} {row.unit}
                        {row.pct !== null ? ` · ${formatPercent(-row.pct, { fractionDigits: 0, signed: true })}` : ""}
                        {row.value !== 0 ? <span className="block text-ui-xs font-normal text-text-3">{signed(formatMoney(-row.value), -row.value)} {t.din}</span> : null}
                      </td>
                      <td className="px-2 py-3">
                        <Badge appearance="outline" variant={row.level === "crit" ? "destructive" : row.level === "warn" ? "warning" : "secondary"}>
                          {causeText(row)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-ui-xs text-text-3">{t.varianceNote}</p>
        </div>
      )}
    </BottomSheet>
  );
}
