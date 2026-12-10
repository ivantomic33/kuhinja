"use client";

import { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { FOOD_COST_TARGET_LABEL } from "@/lib/calc/recipe-food-cost";
import { parseDecimal } from "@/lib/domain/parse";
import * as sr from "@/lib/i18n/sr";
import "./ingredient-sheet.css";

const copy = sr.create.recipe;
const currency = sr.recipes.foodCost.currency;

export type RecipeFormFieldsProps = {
  /** Input name prefix, e.g. "recipe" → recipeName, recipePortions. */
  namePrefix: string;
  name: string;
  description: string;
  portions: string;
  sellingPrice: string;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
  onPortions: (value: string) => void;
  onSellingPrice: (value: string) => void;
  errors: Record<string, string>;
};

/** Shared recipe fields (create + edit) in the calculator style of the ingredient sheet. */
export function RecipeFormFields({
  namePrefix,
  name,
  description,
  portions,
  sellingPrice,
  onName,
  onDescription,
  onPortions,
  onSellingPrice,
  errors,
}: RecipeFormFieldsProps) {
  const id = useId();
  const portionsValue = parseDecimal(portions);
  const priceValue = parseDecimal(sellingPrice);
  const canDecrease = portionsValue !== null && portionsValue - 1 > 0;

  function stepPortions(delta: number) {
    const next = Math.round(((portionsValue ?? 0) + delta) * 1000) / 1000;
    if (next <= 0) return;
    onPortions(String(next).replace(".", ","));
  }

  const err = (key: string) =>
    errors[key] ? (
      <p id={`${id}-${key}-error`} role="alert" className="text-ui-sm text-danger">
        {errors[key]}
      </p>
    ) : null;
  const described = (key: string) => (errors[key] ? `${id}-${key}-error` : undefined);

  const ready = priceValue !== null && priceValue > 0;
  const stats = [
    { label: copy.portions, value: portionsValue !== null && portionsValue > 0 ? portionsValue.toLocaleString("sr-Latn") : "—" },
    { label: copy.targetLabel, value: FOOD_COST_TARGET_LABEL },
  ];

  return (
    <>
      <section aria-label={copy.preview} data-ready={ready} className="ing-hero">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="ing-hero-dot" />
          <p className="text-ui-xs font-semibold uppercase tracking-[0.14em] text-text-2">{copy.preview}</p>
        </div>
        <div className="mt-2">
          <p className="text-sm text-text-2">{copy.sellingPrice}</p>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2">
            {ready ? (
              <span className="min-w-0 text-4xl font-semibold tracking-tight tabular-nums text-accent [overflow-wrap:anywhere] sm:text-5xl">
                {priceValue.toLocaleString("sr-Latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            ) : (
              <span className="text-4xl font-semibold tracking-tight text-text-3 sm:text-5xl">—</span>
            )}
            <span className="text-sm font-medium text-text-2">{currency}</span>
          </div>
          <p className="mt-1 text-xs text-text-3">{copy.previewHint}</p>
        </div>
        <dl className="ing-hero-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0">
              <dt className="truncate text-ui-xs text-text-3">{stat.label}</dt>
              <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-text">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-2">
        <label className="ing-label" htmlFor={`${id}-name`}>{copy.name}</label>
        <input
          id={`${id}-name`}
          name={`${namePrefix}Name`}
          className="ing-title focus-ring"
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder={copy.namePlaceholder}
          autoComplete="off"
          required
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={described("name")}
        />
        {err("name")}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <label className="ing-label" htmlFor={`${id}-portions`}>{copy.portions}</label>
          <div className="ing-field" data-invalid={errors.portions ? true : undefined}>
            <button type="button" className="ing-step" aria-label={copy.portionsDecrease} disabled={!canDecrease} onClick={() => stepPortions(-1)}>
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <input
              id={`${id}-portions`}
              name={`${namePrefix}Portions`}
              inputMode="decimal"
              className="min-w-0 flex-1 text-center"
              value={portions}
              onChange={(e) => onPortions(e.target.value)}
              required
              aria-invalid={errors.portions ? true : undefined}
              aria-describedby={described("portions")}
            />
            <button type="button" className="ing-step" aria-label={copy.portionsIncrease} onClick={() => stepPortions(1)}>
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
          {err("portions")}
        </div>

        <div className="grid content-start gap-2">
          <label className="ing-label" htmlFor={`${id}-price`}>
            {copy.sellingPrice} <span className="sr-only">({currency})</span>
          </label>
          <div className="ing-field" data-invalid={errors.selling_price ? true : undefined}>
            <span className="ing-addon ing-addon-start" aria-hidden="true">{currency}</span>
            <input
              id={`${id}-price`}
              name={`${namePrefix}SellingPrice`}
              inputMode="decimal"
              className="min-w-0 flex-1 px-3"
              value={sellingPrice}
              onChange={(e) => onSellingPrice(e.target.value)}
              aria-invalid={errors.selling_price ? true : undefined}
              aria-describedby={described("selling_price")}
            />
          </div>
          {err("selling_price")}
        </div>
      </div>

      <div className="grid gap-2">
        <label className="ing-label" htmlFor={`${id}-description`}>
          {copy.description} <span className="font-normal text-text-3">({copy.descriptionOptional})</span>
        </label>
        <div className="ing-field" data-invalid={errors.description ? true : undefined}>
          <input
            id={`${id}-description`}
            name={`${namePrefix}Description`}
            className="min-w-0 flex-1 px-3"
            value={description}
            onChange={(e) => onDescription(e.target.value)}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={described("description")}
          />
        </div>
        {err("description")}
      </div>
    </>
  );
}
