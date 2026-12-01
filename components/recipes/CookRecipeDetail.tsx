"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { allergenLabel, isAllergenCode } from "@/lib/allergens/catalog";
import { formatScaledQuantity, type ScalerUnit } from "@/lib/calc/scaler";
import { cookSr } from "@/lib/i18n/cook";
import {
  clampCookPortions,
  COOK_MAX_PORTIONS,
  COOK_MIN_PORTIONS,
  formatDotDate,
  preparationBlocks,
  scaleCookQty,
  type CookRecipeDetail as Detail,
} from "@/lib/recipes/cook";
import { cn } from "@/lib/utils/cn";

const t = cookSr.recipes;
const SCALER_UNITS = new Set<string>(["g", "kg", "ml", "l", "kom", "pak"]);

function quantityLabel(qty: number, unit: string): string {
  if (SCALER_UNITS.has(unit)) return formatScaledQuantity(qty, unit as ScalerUnit).label;
  return `${new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 2 }).format(qty)} ${unit}`;
}

/** Read-only cook recipe: quantities × portion stepper (starts at recipe.portions, D9). No money. */
export function CookRecipeDetail({ recipe, className }: { recipe: Detail; className?: string }) {
  const [portions, setPortions] = useState(() => clampCookPortions(recipe.portions));
  const prep = preparationBlocks(recipe.description);
  const List = prep.ordered ? "ol" : "div";

  return (
    <article className={cn("tp-card tp-cook-detail flex flex-col overflow-hidden", className)} aria-labelledby={`cook-recipe-${recipe.id}`}>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3 sm:px-[18px]">
        <h2 id={`cook-recipe-${recipe.id}`} className="m-0 text-ui-md font-semibold text-text">{recipe.name}</h2>
        {recipe.allergens.length ? (
          <div className="flex flex-wrap gap-1">
            {recipe.allergens.map((code) => (
              <span key={code} className="tp-alg">{isAllergenCode(code) ? allergenLabel(code) : code}</span>
            ))}
          </div>
        ) : null}
      </header>

      <div className="flex flex-col gap-4 p-4 sm:px-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-ui-sm text-text-2">{t.quantitiesFor}</span>
        <div className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--line)] bg-[var(--card-2)] p-1">
          <button
            type="button"
            className="icon-btn focus-ring"
            aria-label={t.fewer}
            disabled={portions <= COOK_MIN_PORTIONS}
            onClick={() => setPortions((n) => clampCookPortions(n - 1))}
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <output className="min-w-[72px] text-center text-ui-sm font-semibold tabular-nums" aria-live="polite">
            {t.portionsShort(portions)}
          </output>
          <button
            type="button"
            className="icon-btn focus-ring"
            aria-label={t.more}
            disabled={portions >= COOK_MAX_PORTIONS}
            onClick={() => setPortions((n) => clampCookPortions(n + 1))}
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="m-0 flex list-none flex-col p-0">
        {recipe.items.map((item, index) => (
          <li key={`${item.name}-${index}`} className="flex min-h-11 items-center justify-between gap-3 border-b border-[var(--line)] py-2 last:border-b-0">
            <span className="min-w-0 truncate text-ui-sm text-text">{item.name}</span>
            <span className="shrink-0 text-ui-sm font-semibold tabular-nums text-text">
              {quantityLabel(scaleCookQty(item.qty, recipe.portions, portions), item.unit)}
            </span>
          </li>
        ))}
      </ul>

      {prep.lines.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-text-3">{t.preparation}</h3>
          <List className={cn("m-0 flex flex-col gap-1.5 text-ui-sm text-text-2", prep.ordered ? "list-decimal pl-5" : "")}>
            {prep.lines.map((line, index) =>
              prep.ordered ? <li key={index}>{line}</li> : <p key={index} className="m-0 whitespace-pre-line">{line}</p>,
            )}
          </List>
        </section>
      ) : null}

      </div>

      <footer className="border-t border-[var(--line)] px-4 py-3 text-ui-xs text-text-3 sm:px-[18px]">{t.updated(formatDotDate(recipe.updatedAt))}</footer>
    </article>
  );
}
