"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { AllergenNotice } from "@/components/allergens/AllergenNotice";
import { AllergenUpgradePlaceholder } from "@/components/allergens/AllergenUpgradePlaceholder";
import { BentoCard } from "@/components/ui/BentoCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import {
  getRecipeAllergenMatrix,
  setIngredientAllergens,
  type RecipeAllergenMatrixData,
} from "@/lib/allergens/actions";
import {
  ALLERGEN_CATALOG,
  type AllergenCode,
  type AllergenPresence,
} from "@/lib/allergens/catalog";
import {
  buildRecipeAllergenMatrix,
  presenceAriaLabel,
  presenceSymbol,
} from "@/lib/allergens/matrix";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

const CHIP =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border text-ui-sm font-bold";

function chipClass(presence: AllergenPresence | null) {
  if (presence === "contains") return "border-danger/50 bg-danger/15 text-danger";
  if (presence === "trace") return "border-warning/50 bg-warning/10 text-warning";
  return "border-dashed border-border-strong text-muted";
}

function AllergenLegend() {
  const A = sr.allergens;
  const rows: { presence: AllergenPresence | null; text: string }[] = [
    { presence: "contains", text: A.legendContains },
    { presence: "trace", text: A.legendTrace },
    { presence: null, text: A.legendNone },
  ];
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3">
      <ul aria-label={A.legendTitle} className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {rows.map((row) => (
          <li key={row.text} className="flex items-center gap-2.5 text-ui-sm text-text">
            <span aria-hidden="true" className={cn(CHIP, "size-7", chipClass(row.presence))}>
              {presenceSymbol(row.presence)}
            </span>
            {row.text}
          </li>
        ))}
      </ul>
      <p className="text-ui-xs text-text-2">{A.matrixHint}</p>
    </div>
  );
}

function AllergenPills({
  title,
  items,
  presence,
}: {
  title: string;
  items: string[];
  presence: AllergenPresence;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border px-4 py-3">
      <p className="text-ui-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li
              key={item}
              className={cn("rounded-full border px-2.5 py-0.5 text-ui-xs font-semibold", chipClass(presence))}
            >
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ui-sm text-text-2">{sr.allergens.none}</p>
      )}
    </div>
  );
}

async function fetchMatrix(recipeId: string) {
  const result = await getRecipeAllergenMatrix({ recipeId });
  if ("error" in result) {
    const err = new Error(result.error.message) as Error & {
      code?: string;
    };
    err.code = result.error.code;
    throw err;
  }
  return result.data;
}

export function RecipeAllergenMatrix({
  recipeId,
  className,
}: {
  recipeId: string;
  className?: string;
}) {
  const { toast } = useToast();
  const query = useQuery({
    queryKey: ["recipe-allergens", recipeId],
    queryFn: () => fetchMatrix(recipeId),
    staleTime: 30_000,
    retry: false,
  });

  const [exporting, setExporting] = useState(false);
  const queryClient = useQueryClient();
  // Saves run one after another so fast clicks can't land out of order.
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const cellMap = useMemo(() => {
    const map = new Map<string, AllergenPresence | null>();
    for (const cell of query.data?.cells ?? []) {
      map.set(`${cell.ingredientId}:${cell.code}`, cell.presence);
    }
    return map;
  }, [query.data?.cells]);

  const totalsMap = useMemo(() => {
    const map = new Map<AllergenCode, AllergenPresence>();
    for (const row of query.data?.totals ?? []) {
      map.set(row.code, row.presence);
    }
    return map;
  }, [query.data?.totals]);

  const containsList = useMemo(
    () =>
      ALLERGEN_CATALOG.filter((entry) => totalsMap.get(entry.code) === "contains").map(
        (entry) => entry.label,
      ),
    [totalsMap],
  );
  const traceList = useMemo(
    () =>
      ALLERGEN_CATALOG.filter((entry) => totalsMap.get(entry.code) === "trace").map(
        (entry) => entry.label,
      ),
    [totalsMap],
  );

  // Cycle one ingredient's allergen (none → contains → trace → none). The cell flips
  // instantly (optimistic); the save runs in the background and rolls back on error.
  const onCycle = useCallback(
    (ingredientId: string, code: AllergenCode) => {
      const key = ["recipe-allergens", recipeId];
      const before = queryClient.getQueryData<RecipeAllergenMatrixData>(key);
      if (!before) return;

      const cells = before.cells.map((cell) => {
        if (cell.ingredientId !== ingredientId || cell.code !== code) return cell;
        const next: AllergenPresence | null =
          cell.presence === null ? "contains" : cell.presence === "contains" ? "trace" : null;
        return { ...cell, presence: next };
      });
      const { totals } = buildRecipeAllergenMatrix(
        before.ingredients.map((ingredient) => ingredient.id),
        cells.flatMap((cell) => (cell.presence ? [{ ...cell, presence: cell.presence }] : [])),
      );
      queryClient.setQueryData<RecipeAllergenMatrixData>(key, { ...before, cells, totals });

      const items = cells.flatMap((cell) =>
        cell.ingredientId === ingredientId && cell.presence
          ? [{ code: cell.code, presence: cell.presence }]
          : [],
      );

      saveQueue.current = saveQueue.current.then(async () => {
        try {
          const result = await setIngredientAllergens({ ingredientId, items });
          if ("error" in result) throw new Error(result.error.message);
          // Ingredient allergens are shared: other recipes' matrices are now stale.
          void queryClient.invalidateQueries({
            queryKey: ["recipe-allergens"],
            predicate: (q) => q.queryKey[1] !== recipeId,
          });
        } catch (error) {
          toast(error instanceof Error ? error.message : sr.allergens.saveFailed, "danger");
          void queryClient.invalidateQueries({ queryKey: key });
        }
      });
    },
    [queryClient, recipeId, toast],
  );

  const onExport = useCallback(async () => {
    setExporting(true);
    try {
      const response = await fetch(
        `/api/allergens/export?format=pdf&recipes=${encodeURIComponent(recipeId)}`,
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string; code?: string };
        } | null;
        throw new Error(body?.error?.message ?? sr.allergens.exportFailed);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `alergeni-${recipeId.slice(0, 8)}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast(error instanceof Error ? error.message : sr.allergens.exportFailed, "danger");
    } finally {
      setExporting(false);
    }
  }, [recipeId, toast]);

  if (query.isLoading) {
    return (
      <BentoCard
        className={className}
        header={
          <h2 className="text-base font-semibold text-text">{sr.allergens.recipeTitle}</h2>
        }
      >
        <p role="status" className="text-sm text-muted">
          {sr.common.loading}
        </p>
      </BentoCard>
    );
  }

  if (query.error) {
    const code = (query.error as Error & { code?: string }).code;
    if (code === "UPGRADE_REQUIRED") {
      return (
        <BentoCard
          className={className}
          header={
            <h2 className="text-base font-semibold text-text">{sr.allergens.recipeTitle}</h2>
          }
        >
          <AllergenUpgradePlaceholder />
        </BentoCard>
      );
    }
    return (
      <BentoCard
        className={className}
        header={
          <h2 className="text-base font-semibold text-text">{sr.allergens.recipeTitle}</h2>
        }
      >
        <p className="text-sm text-danger">{query.error.message}</p>
      </BentoCard>
    );
  }

  const data = query.data!;

  return (
    <BentoCard
      data-spotlight
      className={className}
      header={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-text">{sr.allergens.recipeTitle}</h2>
          <PrimaryButton
            type="button"
            size="sm"
            variant="secondary"
            loading={exporting}
            leftIcon={<Download className="size-4" aria-hidden="true" />}
            onClick={() => void onExport()}
          >
            {sr.allergens.exportPdf}
          </PrimaryButton>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <AllergenPills title={sr.allergens.containsList} items={containsList} presence="contains" />
          <AllergenPills title={sr.allergens.traceList} items={traceList} presence="trace" />
        </div>

        <AllergenLegend />

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-max border-collapse text-left text-ui-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 bg-surface-2 px-3 py-2 align-bottom text-ui-xs font-semibold uppercase tracking-wider text-muted shadow-[1px_0_0_var(--border)]"
                >
                  {sr.allergens.ingredientCol}
                </th>
                {ALLERGEN_CATALOG.map((entry) => (
                  <th
                    key={entry.code}
                    scope="col"
                    className="min-w-14 bg-surface-2 px-1 py-2 text-center align-bottom font-normal"
                    title={entry.label}
                  >
                    <span className="sr-only">{entry.label}</span>
                    <span aria-hidden="true" className="flex flex-col items-center gap-0.5">
                      <span className="whitespace-nowrap text-ui-xs font-semibold text-text">{entry.short}</span>
                      <span className="text-[0.6875rem] tabular-nums text-muted">{entry.uredba}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.ingredients.map((ingredient) => (
                <tr key={ingredient.id} className="border-t border-border">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-44 truncate bg-surface px-3 py-1.5 font-medium text-text shadow-[1px_0_0_var(--border)]"
                  >
                    {ingredient.name}
                  </th>
                  {ALLERGEN_CATALOG.map((entry) => {
                    const presence =
                      cellMap.get(`${ingredient.id}:${entry.code}`) ?? null;
                    const symbol = presenceSymbol(presence);
                    return (
                      <td key={entry.code} className="px-1 py-1.5 text-center tabular-nums">
                        <button
                          type="button"
                          onClick={() => onCycle(ingredient.id, entry.code)}
                          aria-label={`${ingredient.name}: ${entry.label} — ${presenceAriaLabel(presence)}`}
                          title={`${entry.label} — ${presenceAriaLabel(presence)}`}
                          className={cn(
                            CHIP,
                            chipClass(presence),
                            "focus-ring cursor-pointer transition-[transform,background-color,border-color] duration-150 hover:scale-105 hover:border-accent active:scale-95",
                            presence === null && "hover:bg-accent/10",
                          )}
                        >
                          <span aria-hidden="true">{symbol}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t-2 border-border-strong">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface-2 px-3 py-2 font-semibold text-text shadow-[1px_0_0_var(--border)]"
                >
                  {sr.allergens.recipeTotal}
                </th>
                {ALLERGEN_CATALOG.map((entry) => {
                  const presence = totalsMap.get(entry.code) ?? null;
                  const symbol = presenceSymbol(presence);
                  return (
                    <td key={entry.code} className="bg-surface-2 px-1 py-2 text-center">
                      {symbol ? (
                        <span
                          className={cn(CHIP, chipClass(presence), "size-7")}
                          aria-label={`${sr.allergens.recipeTotal}: ${entry.label} — ${presenceAriaLabel(presence)}`}
                        >
                          <span aria-hidden="true">{symbol}</span>
                        </span>
                      ) : (
                        <span className="sr-only">
                          {sr.allergens.recipeTotal}: {entry.label} —{" "}
                          {presenceAriaLabel(null)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        <AllergenNotice />
      </div>
    </BentoCard>
  );
}
