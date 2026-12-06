"use client";

import { useMemo, useState } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import {
  formatMatchPercent,
  type MatchBand,
} from "@/lib/pos-import/match";
import type { PosImportRow } from "@/lib/pos-import/types";
import { cn } from "@/lib/utils/cn";
import { formatDin } from "@/lib/utils/format";

export type MatchRecipeOption = {
  id: string;
  name: string;
};

export type MatchRowState = {
  key: string;
  name: string;
  quantity: number;
  amount: number | null;
  score: number;
  band: MatchBand;
  suggestedRecipeId: string | null;
  recipeId: string | null;
  skipped: boolean;
  manual: boolean;
  /** Persist automatic suggestions and explicit choices on final confirm. */
  remember: boolean;
};

export type MatchFilter = "all" | "matched" | "suggested" | "unmatched" | "skipped";

export function rowMatchStatus(
  row: MatchRowState,
): "matched" | "suggested" | "unmatched" | "skipped" {
  if (row.skipped) return "skipped";
  if (!row.recipeId) return "unmatched";
  if (row.manual || row.band === "high") return "matched";
  return "suggested";
}

export type SavedPosMapping = {
  posNameNorm: string;
  action: "recipe" | "skip";
  recipeId: string | null;
};

export function buildMatchRows(
  rows: PosImportRow[],
  suggestions: Array<{
    key: string;
    score: number;
    band: MatchBand;
    suggestedRecipeId: string | null;
  }>,
  savedMappings: readonly SavedPosMapping[] = [],
  normalizeName: (value: string) => string = (value) => value,
): MatchRowState[] {
  const byKey = new Map(suggestions.map((s) => [s.key, s]));
  const byNorm = new Map(
    savedMappings.map((m) => [m.posNameNorm, m] as const),
  );
  return rows.map((row) => {
    const s = byKey.get(row.name);
    const band = s?.band ?? "low";
    const suggested = s?.suggestedRecipeId ?? null;
    const saved = byNorm.get(normalizeName(row.name));

    if (saved?.action === "skip") {
      return {
        key: row.name,
        name: row.name,
        quantity: row.quantity,
        amount: row.amount,
        score: s?.score ?? 0,
        band,
        suggestedRecipeId: suggested,
        recipeId: null,
        skipped: true,
        manual: true,
        remember: true,
      };
    }

    if (saved?.action === "recipe" && saved.recipeId) {
      return {
        key: row.name,
        name: row.name,
        quantity: row.quantity,
        amount: row.amount,
        score: s?.score ?? 1,
        band: "high" as const,
        suggestedRecipeId: suggested,
        recipeId: saved.recipeId,
        skipped: false,
        manual: true,
        remember: true,
      };
    }

    return {
      key: row.name,
      name: row.name,
      quantity: row.quantity,
      amount: row.amount,
      score: s?.score ?? 0,
      band,
      suggestedRecipeId: suggested,
      // High confidence auto-applies; medium pre-fills as suggestion.
      recipeId: suggested,
      skipped: false,
      manual: false,
      remember: Boolean(suggested),
    };
  });
}

function money(value: number | null): string {
  if (value == null) return "—";
  return formatDin(value);
}

const FILTERS: MatchFilter[] = [
  "all",
  "matched",
  "suggested",
  "unmatched",
  "skipped",
];

const FILTER_LABEL: Record<MatchFilter, string> = {
  all: t.filterAll,
  matched: t.filterMatched,
  suggested: t.filterSuggested,
  unmatched: t.filterUnmatched,
  skipped: t.filterSkipped,
};

const STATUS_LABEL = {
  matched: t.statusMatched,
  suggested: t.statusSuggested,
  unmatched: t.statusUnmatched,
  skipped: t.statusSkipped,
} as const;

export type PosImportMatchStepProps = {
  saleDateLabel: string;
  rows: MatchRowState[];
  recipes: MatchRecipeOption[];
  onChange: (rows: MatchRowState[]) => void;
  onBack: () => void;
  onContinue: () => void;
};

export function PosImportMatchStep({
  saleDateLabel,
  rows,
  recipes,
  onChange,
  onBack,
  onContinue,
}: PosImportMatchStepProps) {
  const [filter, setFilter] = useState<MatchFilter>("all");

  const recipeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of recipes) map.set(r.id, r.name);
    return map;
  }, [recipes]);

  const counts = useMemo(() => {
    let matched = 0;
    let suggested = 0;
    let unmatched = 0;
    let skipped = 0;
    for (const row of rows) {
      const status = rowMatchStatus(row);
      if (status === "matched") matched += 1;
      else if (status === "suggested") suggested += 1;
      else if (status === "skipped") skipped += 1;
      else unmatched += 1;
    }
    return {
      all: rows.length,
      matched,
      suggested,
      unmatched,
      skipped,
      active: matched + suggested,
    };
  }, [rows]);

  const visible = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((row) => rowMatchStatus(row) === filter);
  }, [filter, rows]);

  const updateRow = (key: string, patch: Partial<MatchRowState>) => {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const canContinue = counts.active > 0;

  return (
    <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-ui-lg font-semibold text-text">{t.matchTitle}</h2>
          <p className="mt-1 text-ui-sm text-text-2">
            {saleDateLabel}
            {" · "}
            {t.matchCount(counts.active, rows.length)}
          </p>
          <p className="mt-1 max-w-2xl text-ui-sm text-text-3">{t.matchSubtitle}</p>
        </div>
        <PrimaryButton type="button" variant="secondary" onClick={onBack}>
          {t.backToUpload}
        </PrimaryButton>
      </div>

      {recipes.length === 0 ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-ui-sm text-text">
          {t.matchEmptyRecipes}
        </p>
      ) : null}

      <div
        role="toolbar"
        aria-label={t.filterAria}
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((id) => {
          const count = counts[id];
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={cn(
                "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-ui-sm font-medium",
                active
                  ? "border-accent bg-accent/10 text-text"
                  : "border-border bg-surface-2 text-text-2 hover:bg-surface-3",
              )}
              aria-pressed={active}
            >
              {FILTER_LABEL[id]}
              <span className="tabular-nums text-text-3">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="min-w-full text-left text-ui-sm">
          <thead className="bg-surface-2 text-text-2">
            <tr>
              <th className="px-3 py-2 font-medium">{t.matchColPos}</th>
              <th className="px-3 py-2 font-medium">{t.qtyLabel}</th>
              <th className="px-3 py-2 font-medium">{t.amountLabel}</th>
              <th className="min-w-[14rem] px-3 py-2 font-medium">
                {t.matchColRecipe}
              </th>
              <th className="px-3 py-2 font-medium">{t.matchColScore}</th>
              <th className="px-3 py-2 font-medium">{t.matchColStatus}</th>
              <th className="px-3 py-2 font-medium">
                <span className="sr-only">Akcije</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const status = rowMatchStatus(row);
              return (
                <tr
                  key={row.key}
                  className={cn(
                    "border-t border-border",
                    row.skipped && "opacity-60",
                  )}
                >
                  <td className="px-3 py-2 font-medium text-text">{row.name}</td>
                  <td className="px-3 py-2 tabular-nums text-text">
                    {row.quantity.toLocaleString("sr-Latn")}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-text">
                    {money(row.amount)}
                  </td>
                  <td className="px-3 py-2">
                    <label className="sr-only" htmlFor={`match-recipe-${row.key}`}>
                      {t.matchColRecipe} — {row.name}
                    </label>
                    <select
                      id={`match-recipe-${row.key}`}
                      disabled={row.skipped || recipes.length === 0}
                      value={row.recipeId ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateRow(row.key, {
                          recipeId: value || null,
                          manual: Boolean(value),
                          skipped: false,
                          remember: Boolean(value),
                        });
                      }}
                      className={cn(
                        "h-10 w-full min-w-[12rem] rounded-[10px] border border-border bg-surface-2 px-2 text-ui-sm text-text",
                        "outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
                        "disabled:cursor-not-allowed disabled:opacity-60",
                      )}
                    >
                      <option value="">{t.matchNoRecipe}</option>
                      {recipes.map((recipe) => (
                        <option key={recipe.id} value={recipe.id}>
                          {recipe.name}
                          {row.suggestedRecipeId === recipe.id && !row.manual
                            ? ` · ${formatMatchPercent(row.score)}`
                            : ""}
                        </option>
                      ))}
                    </select>
                    {row.recipeId &&
                    recipeNameById.get(row.recipeId) &&
                    recipeNameById.get(row.recipeId) !== row.name ? (
                      <p className="mt-1 text-ui-xs text-text-3">
                        {recipeNameById.get(row.recipeId)}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-text-2">
                    {formatMatchPercent(row.score)}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={status} />
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="focus-ring rounded-lg px-2 py-1 text-ui-xs font-medium text-text-2 hover:bg-surface-2 hover:text-text"
                      onClick={() =>
                        updateRow(row.key, {
                          skipped: !row.skipped,
                          remember: !row.skipped || Boolean(row.recipeId),
                          ...(row.skipped
                            ? {}
                            : { recipeId: null, manual: false }),
                        })
                      }
                    >
                      {row.skipped ? t.matchUnskip : t.matchSkip}
                    </button>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-3 py-6 text-center text-ui-sm text-text-3"
                >
                  —
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {!canContinue ? (
        <p className="text-ui-sm text-text-2">{t.matchNeedOne}</p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <PrimaryButton
          type="button"
          disabled={!canContinue}
          onClick={onContinue}
        >
          {t.continueToReview}
        </PrimaryButton>
      </div>
    </section>
  );
}

function StatusBadge({
  status,
}: {
  status: "matched" | "suggested" | "unmatched" | "skipped";
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-ui-xs font-medium",
        status === "matched" && "bg-success/15 text-success",
        status === "suggested" && "bg-accent/15 text-accent",
        status === "unmatched" && "bg-surface-3 text-text-2",
        status === "skipped" && "bg-surface-2 text-text-3",
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
