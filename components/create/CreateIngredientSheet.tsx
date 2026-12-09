"use client";

import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { FieldHelp } from "@/components/ui/FieldHelp";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { readVersionConflictMessage } from "@/lib/auth/version-conflict";
import { parseDecimal } from "@/lib/domain/parse";
import { updateVersioned } from "@/lib/domain/versioned-update-client";
import { getPrimaryVenueId } from "@/lib/domain/venue";
import { useOnline } from "@/lib/hooks/useOnline";
import { usePlan } from "@/lib/hooks/usePlan";
import * as sr from "@/lib/i18n/sr";
import {
  saveIngredients,
  type CachedIngredient,
} from "@/lib/offline/cache";
import { createIngredientAction } from "@/lib/plan/actions";
import {
  canCreateIngredient,
  FREE_MAX_INGREDIENTS,
} from "@/lib/plan/entitlements";
import { getFreeLimitCode } from "@/lib/plan/free-limit";
import {
  ingredientInsertSchema,
  ingredientPurchaseSchema,
  ingredientUnitSchema,
  type IngredientUnitInput,
} from "@/lib/schemas/domain";
import { effectivePrice, roundDisplay } from "@/lib/calc/foodcost";
import { unitPrice } from "@/lib/calc/prices";
import { cn } from "@/lib/utils/cn";
import "./ingredient-sheet.css";

const UNITS = ingredientUnitSchema.options;
const MAX_WASTE = 99.99;
const WASTE_PRESETS = [0, 5, 10, 15, 20] as const;
const copy = sr.create.ingredient;

const UNIT_LABELS: Record<IngredientUnitInput, string> = {
  g: sr.recipes.units.g,
  kg: sr.recipes.units.kg,
  ml: sr.recipes.units.ml,
  l: sr.recipes.units.l,
  kom: sr.recipes.units.kom,
  pak: sr.recipes.units.pak,
};

export type CreateIngredientSheetProps = {
  open: boolean;
  onClose: () => void;
  venueId?: string | null;
  currentCount: number;
  existing?: CachedIngredient[];
  ingredient?: CachedIngredient | null;
  onCreated?: (ingredient: CachedIngredient) => void;
};

export function CreateIngredientSheet({
  open,
  onClose,
  venueId: venueIdProp,
  currentCount,
  existing = [],
  ingredient,
  onCreated,
}: CreateIngredientSheetProps) {
  const router = useRouter();
  const online = useOnline(true);
  const { plan } = usePlan();
  const { showFreeLimit, handleError } = usePlanUi();
  const { toast } = useToast();

  const [name, setName] = useState(ingredient?.name ?? "");
  const [unit, setUnit] = useState<IngredientUnitInput>(ingredient?.unit ?? "kg");
  const [unitAmount, setUnitAmount] = useState("1");
  const [price, setPrice] = useState(ingredient ? String(ingredient.price) : "");
  const [waste, setWaste] = useState(String(ingredient?.waste_percent ?? 0));
  const [notes, setNotes] = useState(ingredient?.notes ?? "");
  const [duplicateName, setDuplicateName] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();
  const [conflict, setConflict] = useState(false);
  const formId = useId();
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const remainingFree = Math.max(0, FREE_MAX_INGREDIENTS - currentCount);

  const amountValue = parseDecimal(unitAmount);
  const productPrice = parseDecimal(price);
  const wasteValue = parseDecimal(waste);
  const purchase = ingredientPurchaseSchema.safeParse({
    unit,
    unitAmount: amountValue,
    price: productPrice,
    waste: wasteValue,
  });
  const purchaseErrors = purchase.success ? {} : purchase.error.flatten().fieldErrors;
  const unitPricePreview = amountValue === null || productPrice === null ? null : unitPrice(productPrice, amountValue);
  const errors = {
    ingredientName: !name.trim() ? sr.auth.errors.required
      : !ingredientInsertSchema.shape.name.safeParse(name).success ? copy.nameTooLong
      : duplicateName ? sr.create.duplicateName : undefined,
    ingredientUnitAmount: purchaseErrors.unitAmount ? copy.unitAmountError : undefined,
    ingredientPrice: purchaseErrors.price || (!purchaseErrors.unitAmount && unitPricePreview === null)
      ? copy.priceError : undefined,
    ingredientWasteInput: purchaseErrors.waste || wasteValue === null || wasteValue > MAX_WASTE
      || Number(wasteValue.toFixed(2)) !== wasteValue ? copy.wasteError : undefined,
    ingredientNotes: ingredientInsertSchema.shape.notes.safeParse(notes).success ? undefined : copy.notesTooLong,
  };
  const firstInvalid = Object.keys(errors).find(key => errors[key as keyof typeof errors]);
  const wasteNum = Math.min(MAX_WASTE, Math.max(0, Number((wasteValue ?? 0).toFixed(2))));
  const wasteText = `${wasteNum.toLocaleString("sr-Latn", { maximumFractionDigits: 2 })}%`;
  const adjustedPrice = unitPricePreview !== null && wasteValue !== null && !errors.ingredientWasteInput
    ? effectivePrice(unitPricePreview, wasteValue) : Number.NaN;
  const effectivePricePreview = Number.isFinite(adjustedPrice) ? adjustedPrice : null;

  function visibleError(field: keyof typeof errors) {
    return touched[field] ? errors[field] : undefined;
  }

  function touch(field: keyof typeof errors) {
    setTouched(previous => ({ ...previous, [field]: true }));
  }

  function focusField(form: HTMLFormElement, name: string) {
    const field = form.elements.namedItem(name);
    if (field instanceof HTMLElement) requestAnimationFrame(() => field.focus());
  }

  function reset() {
    setName("");
    setUnit("kg");
    setUnitAmount("1");
    setPrice("");
    setWaste("0");
    setNotes("");
    setDuplicateName(false);
    setFormError(undefined);
    setConflict(false);
    setTouched({});
  }

  function handleClose() {
    if (loading) return;
    reset();
    onClose();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || conflict) return;
    const form = event.currentTarget;
    setFormError(undefined);

    if (firstInvalid || !purchase.success || unitPricePreview === null) {
      setTouched(Object.fromEntries(Object.keys(errors).map(field => [field, true])));
      if (firstInvalid) focusField(form, firstInvalid);
      return;
    }

    if (!online) {
      setFormError(sr.create.offline);
      return;
    }

    if (!ingredient && !canCreateIngredient(plan, currentCount)) {
      showFreeLimit("FREE_LIMIT_INGREDIENTS");
      return;
    }

    setLoading(true);
    try {
      const venueId = ingredient?.venue_id ?? venueIdProp ?? await getPrimaryVenueId();
      if (!venueId) {
        setFormError(sr.create.noVenue);
        return;
      }

      const parsed = ingredientInsertSchema.safeParse({
        venue_id: venueId,
        name,
        unit: purchase.data.unit,
        price: unitPricePreview,
        waste_percent: purchase.data.waste,
        notes: notes.trim() || null,
      });
      if (!parsed.success) {
        setFormError(sr.create.genericError);
        return;
      }

      if (ingredient && ingredient.version === undefined) {
        setConflict(true);
        setFormError(sr.pwa.versionConflict);
        return;
      }
      const { venue_id, ...patch } = parsed.data;
      const result = ingredient?.version === undefined
        ? await createIngredientAction({ venue_id, ...patch })
        : await updateVersioned("ingredients", { id: ingredient.id, version: ingredient.version, patch });

      if ("error" in result) {
        const conflictMessage = readVersionConflictMessage(result.error);
        if (conflictMessage) {
          setConflict(true);
          setFormError(conflictMessage);
          return;
        }
        const limitCode = getFreeLimitCode(result.error);
        if (limitCode || result.error.code === "LIMIT_REACHED") {
          showFreeLimit(limitCode ?? "FREE_LIMIT_INGREDIENTS");
          return;
        }
        if (handleError(result.error)) return;
        if (
          result.error.code === "VALIDATION_ERROR" &&
          result.error.message === "duplicate"
        ) {
          setDuplicateName(true);
          touch("ingredientName");
          focusField(form, "ingredientName");
          return;
        }
        if (result.error.code === "VALIDATION_ERROR" && result.error.message === "unit_in_use") {
          setFormError(sr.create.unitInUse);
          return;
        }
        setFormError(sr.create.genericError);
        return;
      }

      const data = result.data;
      const created: CachedIngredient = {
        id: data.id,
        venue_id: data.venue_id,
        name: data.name,
        unit: data.unit as CachedIngredient["unit"],
        price: Number(data.price) || 0,
        waste_percent: Number(data.waste_percent) || 0,
        notes: data.notes,
        version: data.version,
      };

      const merged = [
        ...existing.filter((row) => row.id !== created.id),
        created,
      ].sort((a, b) => a.name.localeCompare(b.name, "sr"));
      void saveIngredients(merged);

      onCreated?.(created);
      toast(ingredient ? copy.editSuccess : copy.success, "success");
      reset();
      onClose();
      router.refresh();
    } catch (error) {
      if (handleError(error)) return;
      setFormError(sr.create.genericError);
    } finally {
      setLoading(false);
    }
  }

  const priceError = visibleError("ingredientPrice");
  const wasteError = visibleError("ingredientWasteInput");
  const amountError = visibleError("ingredientUnitAmount");
  const canDecrease = amountValue !== null && amountValue - 1 > 0;

  function stepAmount(delta: number) {
    const next = Math.round(((amountValue ?? 0) + delta) * 1000) / 1000;
    if (next <= 0) return;
    setUnitAmount(String(next).replace(".", ","));
    touch("ingredientUnitAmount");
  }

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title={ingredient ? copy.editTitle : copy.title}
      size="md"
      description={ingredient ? undefined :
        <span>
          {copy.limitFreeRemaining} {remainingFree} {copy.limitFreeOf} {FREE_MAX_INGREDIENTS}
          {" · "}
          {copy.limitPremium}
        </span>
      }
      footer={
        <div className="grid gap-3">
          {formError ? <p id={`${formId}-error`} role="alert" className="text-sm text-danger">{formError}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            {conflict ? (
              <PrimaryButton type="button" variant="secondary" onClick={() => window.location.reload()}>
                {sr.pwa.versionConflictRefresh}
              </PrimaryButton>
            ) : null}
            <PrimaryButton type="button" variant="ghost" onClick={handleClose} disabled={loading}>
              {sr.common.cancel}
            </PrimaryButton>
            <PrimaryButton
              type="submit"
              form={formId}
              loading={loading}
              disabled={conflict}
              aria-describedby={conflict && formError ? `${formId}-error` : undefined}
            >
              {ingredient ? sr.common.save : copy.submit}
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <form id={formId} className="ing-form grid gap-6" onSubmit={onSubmit} noValidate>
        <IngredientPriceHero
          unit={unit}
          unitAmount={amountValue}
          packagePrice={productPrice}
          unitPricePreview={unitPricePreview}
          effectivePricePreview={effectivePricePreview}
          wasteText={errors.ingredientWasteInput ? null : wasteText}
        />

        <div className="grid gap-1.5">
          <label htmlFor={`${formId}-name`} className="ing-label">{copy.name} *</label>
          <input
            id={`${formId}-name`}
            name="ingredientName"
            value={name}
            onChange={event => {
              setName(event.currentTarget.value);
              setDuplicateName(false);
            }}
            onBlur={() => touch("ingredientName")}
            autoComplete="off"
            required
            aria-invalid={visibleError("ingredientName") ? true : undefined}
            aria-describedby={visibleError("ingredientName") ? `${formId}-name-error` : undefined}
            className="ing-title focus-ring"
          />
          {visibleError("ingredientName")
            ? <p id={`${formId}-name-error`} role="alert" className="text-sm text-danger">{visibleError("ingredientName")}</p>
            : null}
        </div>

        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <p className="ing-label">{copy.unit} *</p>
            <FieldHelp label={copy.unit}>{sr.onboarding.fieldHelp.unit}</FieldHelp>
          </div>
          <SegmentedControl<IngredientUnitInput>
            ariaLabel={copy.unit}
            value={unit}
            onChange={setUnit}
            size="sm"
            className="ing-pills"
            options={UNITS.map(value => ({ value, label: UNIT_LABELS[value] }))}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <label htmlFor={`${formId}-amount`} className="ing-label">{copy.unitAmount} *</label>
            <div className="ing-field" data-invalid={amountError ? true : undefined}>
              <button
                type="button"
                className="ing-step focus-ring"
                aria-label={copy.amountDecrease}
                aria-controls={`${formId}-amount`}
                disabled={!canDecrease}
                onClick={() => stepAmount(-1)}
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
              <input
                id={`${formId}-amount`}
                name="ingredientUnitAmount"
                inputMode="decimal"
                value={unitAmount}
                onChange={event => setUnitAmount(event.currentTarget.value)}
                onBlur={() => touch("ingredientUnitAmount")}
                placeholder="1"
                required
                aria-invalid={amountError ? true : undefined}
                aria-describedby={amountError ? `${formId}-amount-error` : `${formId}-amount-hint`}
                className="min-w-0 flex-1 text-center"
              />
              <span aria-hidden="true" className="ing-addon">{UNIT_LABELS[unit]}</span>
              <button
                type="button"
                className="ing-step focus-ring"
                aria-label={copy.amountIncrease}
                aria-controls={`${formId}-amount`}
                onClick={() => stepAmount(1)}
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </div>
            {amountError
              ? <p id={`${formId}-amount-error`} role="alert" className="text-sm text-danger">{amountError}</p>
              : <p id={`${formId}-amount-hint`} className="ing-hint">{copy.amountHint}</p>}
          </div>

          <div className="grid content-start gap-2">
            <div className="flex items-center gap-2">
              <label htmlFor={`${formId}-price`} className="ing-label">
                {copy.price} *
                <span className="sr-only"> ({copy.pricePrefix})</span>
              </label>
              <FieldHelp label={copy.price}>{sr.onboarding.fieldHelp.price}</FieldHelp>
            </div>
            <div className="ing-field" data-invalid={priceError ? true : undefined}>
              <span aria-hidden="true" className="ing-addon ing-addon-start">{copy.pricePrefix}</span>
              <input
                id={`${formId}-price`}
                name="ingredientPrice"
                inputMode="decimal"
                value={price}
                onChange={event => setPrice(event.currentTarget.value)}
                onBlur={() => touch("ingredientPrice")}
                placeholder="1990,00"
                required
                aria-invalid={priceError ? true : undefined}
                aria-describedby={priceError ? `${formId}-price-error` : `${formId}-price-hint`}
                className="min-w-0 flex-1 px-3"
              />
            </div>
            {priceError
              ? <p id={`${formId}-price-error`} role="alert" className="text-sm text-danger">{priceError}</p>
              : <p id={`${formId}-price-hint`} className="ing-hint">{copy.packageHint}</p>}
          </div>
        </div>

        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor={`${formId}-waste`} className="ing-label">{copy.waste}</label>
            <FieldHelp label={copy.waste}>{sr.onboarding.fieldHelp.waste}</FieldHelp>
          </div>
          <input
            id={`${formId}-waste`}
            name="ingredientWaste"
            type="range"
            min={0}
            max={MAX_WASTE}
            step="any"
            value={wasteNum}
            aria-valuetext={wasteText}
            onChange={event => setWaste(String(Number(event.currentTarget.valueAsNumber.toFixed(2))))}
            style={{ "--fill": `${(wasteNum / MAX_WASTE) * 100}%` } as CSSProperties}
            className="ing-range focus-ring rounded-md"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={copy.wastePresets} className="flex flex-wrap gap-1.5">
              {WASTE_PRESETS.map(preset => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={wasteValue === preset}
                  onClick={() => setWaste(String(preset))}
                  className="ing-chip focus-ring"
                >
                  {preset}%
                </button>
              ))}
            </div>
            <div className="ing-field w-28" data-invalid={wasteError ? true : undefined}>
              <input
                name="ingredientWasteInput"
                inputMode="decimal"
                value={waste}
                onChange={event => setWaste(event.currentTarget.value)}
                onBlur={() => touch("ingredientWasteInput")}
                aria-label={`${copy.waste} · ${copy.wasteInput}`}
                aria-invalid={wasteError ? true : undefined}
                aria-describedby={wasteError ? `${formId}-waste-error` : undefined}
                className="min-w-0 flex-1 pl-3 text-right"
              />
              <span aria-hidden="true" className="ing-addon">%</span>
            </div>
          </div>
          {wasteError ? <p id={`${formId}-waste-error`} role="alert" className="text-sm text-danger">{wasteError}</p> : null}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor={`${formId}-notes`} className="ing-label">
            {copy.notes} <span className="font-normal text-text-3">({copy.notesOptional})</span>
          </label>
          <div className="ing-field" data-invalid={visibleError("ingredientNotes") ? true : undefined}>
            <input
              id={`${formId}-notes`}
              name="ingredientNotes"
              value={notes}
              onChange={event => setNotes(event.currentTarget.value)}
              onBlur={() => touch("ingredientNotes")}
              aria-invalid={visibleError("ingredientNotes") ? true : undefined}
              aria-describedby={visibleError("ingredientNotes") ? `${formId}-notes-error` : undefined}
              className="min-w-0 flex-1 px-3.5"
            />
          </div>
          {visibleError("ingredientNotes")
            ? <p id={`${formId}-notes-error`} role="alert" className="text-sm text-danger">{visibleError("ingredientNotes")}</p>
            : null}
        </div>
      </form>
    </BottomSheet>
  );
}

function IngredientPriceHero({
  unit,
  unitAmount,
  packagePrice,
  unitPricePreview,
  effectivePricePreview,
  wasteText,
}: {
  unit: IngredientUnitInput;
  unitAmount: number | null;
  packagePrice: number | null;
  unitPricePreview: number | null;
  effectivePricePreview: number | null;
  wasteText: string | null;
}) {
  const suffix = `${copy.pricePrefix}/${UNIT_LABELS[unit]}`;
  const money = (value: number) => roundDisplay(value).toLocaleString("sr-Latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const packageText = unitAmount !== null && packagePrice !== null && unitAmount > 0
    ? `${unitAmount.toLocaleString("sr-Latn")} ${UNIT_LABELS[unit]} · ${money(packagePrice)} ${copy.pricePrefix}`
    : "—";
  const stats = [
    { label: copy.unitPriceHint, value: unitPricePreview === null ? "—" : `${money(unitPricePreview)} ${suffix}` },
    { label: copy.waste, value: wasteText ?? "—" },
    { label: copy.packageLabel, value: packageText, wide: true },
  ];

  return (
    <section aria-label={copy.livePreview} data-ready={effectivePricePreview !== null} className="ing-hero">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="ing-hero-dot" />
        <p className="text-ui-xs font-semibold uppercase tracking-[0.14em] text-text-2">{copy.livePreview}</p>
      </div>
      <div className="mt-2">
        <p className="text-sm text-text-2">{sr.ingredients.effectivePrice}</p>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2">
          {effectivePricePreview === null ? (
            <span className="text-4xl font-semibold tracking-tight text-text-3 sm:text-5xl">—</span>
          ) : (
            <span className="min-w-0 text-4xl font-semibold tracking-tight tabular-nums text-accent [overflow-wrap:anywhere] sm:text-5xl">
                {roundDisplay(effectivePricePreview).toLocaleString("sr-Latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
          )}
          <span className="text-sm font-medium text-text-2">{suffix}</span>
        </div>
        <p className="mt-1 text-xs text-text-3">{sr.ingredients.effectivePriceHint}</p>
      </div>
      <dl className="ing-hero-stats">
        {stats.map(stat => (
          <div key={stat.label} className={cn("min-w-0", stat.wide && "max-sm:hidden")}>
            <dt className="truncate text-ui-xs text-text-3">{stat.label}</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-text">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
