"use client";

import { AlertTriangle } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import type { PosImportPreview } from "@/lib/pos-import/calc";
import { formatQty } from "@/lib/stock/math";
import { formatMoney, formatPercent } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export type PosImportReviewStepProps = {
  saleDateLabel: string;
  posAmount: number | null;
  preview: PosImportPreview;
  onBack: () => void;
  onConfirm: () => void;
};

function money(value: number, digits = 0): string {
  return `${formatMoney(value, { fractionDigits: digits })} ${t.din}`;
}

export function PosImportReviewStep({
  saleDateLabel,
  posAmount,
  preview,
  onBack,
  onConfirm,
}: PosImportReviewStepProps) {
  const { stats, deductions, foodCost } = preview;
  const fcTone =
    foodCost.percent == null
      ? undefined
      : foodCost.percent > 35
        ? "text-danger"
        : foodCost.percent >= 28
          ? "text-success"
          : undefined;

  return (
    <section className="grid gap-5 rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-ui-lg font-semibold text-text">{t.reviewTitle}</h2>
          <p className="mt-1 text-ui-sm text-text-2">{saleDateLabel}</p>
          <p className="mt-1 max-w-2xl text-ui-sm text-text-3">
            {t.reviewSubtitle}
          </p>
        </div>
        <PrimaryButton type="button" variant="secondary" onClick={onBack}>
          {t.backToMatch}
        </PrimaryButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi label={t.kpiMatched} value={String(stats.recipeCount)} />
        <Kpi
          label={t.kpiPortions}
          value={stats.totalPortions.toLocaleString("sr-Latn")}
        />
        <Kpi
          label={t.kpiPosAmount}
          value={posAmount == null ? "—" : money(posAmount, 2)}
        />
        <Kpi
          label={t.kpiFoodCost}
          value={
            foodCost.percent == null ? "—" : formatPercent(foodCost.percent)
          }
          valueClassName={fcTone}
        />
        <Kpi
          label={t.kpiDeductionValue}
          value={money(stats.deductionValue, 0)}
        />
        <Kpi label={t.kpiIngredients} value={String(stats.ingredientLines)} />
      </div>

      {stats.negativeStock > 0 || stats.missingStock > 0 ? (
        <div className="grid gap-2">
          {stats.negativeStock > 0 ? (
            <p className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-ui-sm text-text">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-danger"
                aria-hidden="true"
              />
              <span>{t.warningNegative(stats.negativeStock)}</span>
            </p>
          ) : null}
          {stats.missingStock > 0 ? (
            <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-ui-sm text-text">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>{t.warningMissing(stats.missingStock)}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="border-b border-border bg-surface-2 px-3 py-2">
            <h3 className="text-ui-sm font-semibold text-text">
              {t.deductionsTitle}
            </h3>
          </div>
          {deductions.length === 0 ? (
            <p className="px-3 py-4 text-ui-sm text-text-3">
              {t.deductionsEmpty}
            </p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <table className="min-w-full text-left text-ui-sm">
                <thead className="sticky top-0 bg-surface-2 text-text-2">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t.colIngredient}</th>
                    <th className="px-3 py-2 font-medium">{t.colBefore}</th>
                    <th className="px-3 py-2 font-medium">{t.colDelta}</th>
                    <th className="px-3 py-2 font-medium">{t.colAfter}</th>
                  </tr>
                </thead>
                <tbody>
                  {deductions.map((line) => (
                    <tr
                      key={line.ingredientId}
                      className="border-t border-border"
                    >
                      <td className="px-3 py-2 text-text">
                        {line.name}
                        <span className="ml-1 text-text-3">{line.unit}</span>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-text-2">
                        {formatQty(line.before)}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-text">
                        −{formatQty(line.qty)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 tabular-nums font-medium",
                          line.after < 0 ? "text-danger" : "text-text",
                        )}
                      >
                        {formatQty(line.after)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-border">
          <div className="border-b border-border bg-surface-2 px-3 py-2">
            <h3 className="text-ui-sm font-semibold text-text">
              {t.foodCostTitle}
            </h3>
          </div>
          {foodCost.dishes.length === 0 ? (
            <p className="px-3 py-4 text-ui-sm text-text-3">{t.foodCostEmpty}</p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <table className="min-w-full text-left text-ui-sm">
                <thead className="sticky top-0 bg-surface-2 text-text-2">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t.foodCostDish}</th>
                    <th className="px-3 py-2 font-medium">
                      {t.foodCostPortions}
                    </th>
                    <th className="px-3 py-2 font-medium">{t.foodCostCost}</th>
                    <th className="px-3 py-2 font-medium">{t.foodCostPct}</th>
                  </tr>
                </thead>
                <tbody>
                  {foodCost.dishes.map((dish) => (
                    <tr key={dish.id} className="border-t border-border">
                      <td className="px-3 py-2 text-text">{dish.name}</td>
                      <td className="px-3 py-2 tabular-nums text-text-2">
                        {dish.portions.toLocaleString("sr-Latn")}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-text">
                        {money(dish.cost, 0)}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-text-2">
                        {dish.percent == null
                          ? "—"
                          : formatPercent(dish.percent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-surface-2 font-medium">
                    <td className="px-3 py-2 text-text" colSpan={2}>
                      {t.kpiFoodCost}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-text">
                      {money(foodCost.cost, 0)}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2 tabular-nums",
                        fcTone ?? "text-text",
                      )}
                    >
                      {foodCost.percent == null
                        ? "—"
                        : formatPercent(foodCost.percent)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <PrimaryButton type="button" onClick={onConfirm}>
          {t.confirmImport}
        </PrimaryButton>
      </div>
    </section>
  );
}

function Kpi({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 px-3 py-3">
      <p className="text-ui-xs font-medium uppercase tracking-wide text-text-3">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-ui-lg font-semibold tabular-nums text-text",
          valueClassName,
        )}
      >
        {value}
      </p>
    </div>
  );
}
