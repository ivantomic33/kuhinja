"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, MapPin, Minus, Plus, Trash2 } from "lucide-react";
import "@/components/create/ingredient-sheet.css";
import "./restock-sheet.css";
import { LockChip } from "@/components/plan/LockChip";
import { Combobox } from "@/components/ui/Combobox";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { parseDecimal } from "@/lib/domain/parse";
import * as sr from "@/lib/i18n/sr";
import { stockSr as t } from "@/lib/i18n/stock";
import { minPlanFor } from "@/lib/plan/entitlements";
import { restockIngredientPriceSchema } from "@/lib/schemas/stock";
import { applyRestock } from "@/lib/stock/actions";
import { formatQty } from "@/lib/stock/math";
import { STORAGE_LOCATIONS, type StockRow, type StorageLocation } from "@/lib/stock/types";
import { cn } from "@/lib/utils/cn";
import { formatDin } from "@/lib/utils/format";

const stepFor = (unit: string) => (/^(kom|pak|kut|fl)/i.test(unit) ? 1 : 0.5);

type RowDraft = {
  key: string;
  ingredientId: string;
  qty: string;
  price: string;
  location: StorageLocation | "";
};

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now() + Math.random());
}

function hasInvalidPrice(draft: RowDraft) {
  const qty = parseDecimal(draft.qty);
  return Boolean(draft.ingredientId && qty !== null && qty > 0 && draft.price.trim() &&
    !restockIngredientPriceSchema.safeParse({
      ingredientId: draft.ingredientId,
      newPrice: parseDecimal(draft.price),
    }).success);
}

export type RestockModalProps = {
  open: boolean;
  onClose: () => void;
  venueId: string;
  rows: StockRow[];
  preferIngredientId?: string | null;
  userId?: string | null;
  /** Pro+: allow nabavna cena on save. */
  canSetPrice?: boolean;
  /** Cap on stock_levels rows; unlimited when omitted / non-finite. */
  maxStockItems?: number;
  /** Current count of ingredients that already have a stock row. */
  stockItemCount?: number;
  onLimitReached?: () => void;
  onSaved: () => void;
};

export function RestockModal({
  open,
  onClose,
  venueId,
  rows,
  preferIngredientId,
  userId,
  canSetPrice = true,
  maxStockItems,
  stockItemCount = 0,
  onLimitReached,
  onSaved,
}: RestockModalProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<RowDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPriceErrors, setShowPriceErrors] = useState(false);
  const formId = useId();

  const limited = maxStockItems != null && Number.isFinite(maxStockItems);
  const canAddNew = !limited || stockItemCount < (maxStockItems as number);
  const selectableRows = useMemo(
    () => (canAddNew ? rows : rows.filter((row) => row.hasLevel)),
    [canAddNew, rows]
  );

  useEffect(() => {
    if (!open) return;
    const pool = selectableRows.length > 0 ? selectableRows : rows;
    const preferred =
      preferIngredientId &&
      pool.some((row) => row.ingredientId === preferIngredientId)
        ? preferIngredientId
        : (pool[0]?.ingredientId ?? "");
    setDrafts([
      {
        key: newKey(),
        ingredientId: preferred,
        qty: "",
        price: "",
        location: pool.find((row) => row.ingredientId === preferred)?.location ?? "",
      },
    ]);
    setError(null);
    setShowPriceErrors(false);
    setLoading(false);
  }, [open, preferIngredientId, rows, selectableRows]);

  const validCount = useMemo(
    () =>
      drafts.filter((d) => {
        const qty = parseDecimal(d.qty);
        return Boolean(d.ingredientId) && qty != null && qty > 0;
      }).length,
    [drafts]
  );

  let totalValue = 0;
  let totalUnits = 0;
  for (const d of drafts) {
    const qty = parseDecimal(d.qty);
    if (!d.ingredientId || qty == null || qty <= 0) continue;
    totalUnits += qty;
    const price = parseDecimal(d.price) ?? rows.find((r) => r.ingredientId === d.ingredientId)?.price ?? 0;
    totalValue += qty * price;
  }
  totalUnits = Math.round(totalUnits * 1000) / 1000;

  const usedIds = useMemo(
    () => new Set(drafts.map((d) => d.ingredientId).filter(Boolean)),
    [drafts]
  );

  const canAddAnotherRow = useMemo(() => {
    const pool = selectableRows.length > 0 ? selectableRows : rows;
    return pool.some((row) => !usedIds.has(row.ingredientId));
  }, [rows, selectableRows, usedIds]);

  function optionsFor(draft: RowDraft): StockRow[] {
    const pool = selectableRows.length > 0 ? selectableRows : rows;
    return pool.filter(
      (row) =>
        row.ingredientId === draft.ingredientId ||
        !usedIds.has(row.ingredientId)
    );
  }

  function updateDraft(key: string, patch: Partial<RowDraft>) {
    setDrafts((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  function addRow() {
    const pool = selectableRows.length > 0 ? selectableRows : rows;
    const next = pool.find((row) => !usedIds.has(row.ingredientId));
    if (!next) return;
    setDrafts((prev) => [
      ...prev,
      {
        key: newKey(),
        ingredientId: next.ingredientId,
        qty: "",
        price: "",
        location: next.location ?? "",
      },
    ]);
  }

  function removeRow(key: string) {
    setDrafts((prev) =>
      prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)
    );
  }

  function goUpgrade() {
    toast(t.restockPriceLocked);
    router.push("/premium");
  }

  async function handleSave() {
    if (canSetPrice && drafts.some(hasInvalidPrice)) {
      setError(null);
      setShowPriceErrors(true);
      return;
    }

    const lines = drafts
      .map((d) => {
        const qty = parseDecimal(d.qty);
        const price = parseDecimal(d.price);
        if (!d.ingredientId || qty == null || qty <= 0) return null;
        return {
          ingredientId: d.ingredientId,
          qty,
          unitCost: canSetPrice ? price : null,
          location: d.location || null,
        };
      })
      .filter(Boolean) as Array<{
      ingredientId: string;
      qty: number;
      unitCost?: number | null;
      location?: StorageLocation | null;
    }>;

    if (lines.length === 0) {
      setError(sr.auth.errors.required);
      return;
    }

    if (limited) {
      const existingIds = new Set(
        rows.filter((row) => row.hasLevel).map((row) => row.ingredientId)
      );
      const newIds = new Set(
        lines
          .map((line) => line.ingredientId)
          .filter((id) => id && !existingIds.has(id))
      );
      if (existingIds.size + newIds.size > (maxStockItems as number)) {
        onLimitReached?.();
        setError(t.limitReached.replace("{n}", String(maxStockItems)));
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      await applyRestock({
        venueId,
        lines,
        userId,
        updatePrices: canSetPrice,
        maxStockItems: limited ? maxStockItems : undefined,
      });
      toast(`${t.restockSuccess} (${lines.length})`);
      onSaved();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err ?? "");
      if (message.includes("FREE_LIMIT_STOCK_ITEMS")) {
        onLimitReached?.();
        setError(
          t.limitReached.replace(
            "{n}",
            String(maxStockItems ?? stockItemCount)
          )
        );
      } else {
        setError(sr.common.error);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.restockTitle}
      description={t.restockSub}
      size="lg"
      className="md:w-[min(100%-32px,820px)]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p id={`${formId}-count`} className="text-sm tabular-nums text-text-2">
            {validCount === 0
              ? rows.length === 0 ? t.emptyHint : t.restockPickHint
              : `${t.restockCount}: ${validCount}`}
          </p>
          <div className="flex gap-2">
            <PrimaryButton variant="secondary" onClick={onClose}>
              {sr.common.cancel}
            </PrimaryButton>
            <PrimaryButton
              loading={loading}
              disabled={validCount === 0}
              aria-describedby={validCount === 0 ? `${formId}-count` : undefined}
              onClick={() => void handleSave()}
            >
              {t.restockSave}
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <div className="restock-list">
        <section className="ing-hero rs-hero" data-ready={validCount > 0 || undefined} aria-live="polite">
          <div className="flex items-center gap-2">
            <span className="ing-hero-dot" aria-hidden="true" />
            <span className="text-ui-xs font-semibold uppercase tracking-wide text-text-3">{t.restockHeroLabel}</span>
          </div>
          <div className="ing-hero-stats">
            <div><p className="ing-hint">{t.restockHeroItems}</p><p className="rs-stat">{validCount}</p></div>
            <div><p className="ing-hint">{t.restockHeroValue}</p><p className="rs-stat">{formatDin(totalValue)} <small>din</small></p></div>
            <div><p className="ing-hint">{t.restockHeroUnits}</p><p className="rs-stat">{totalUnits}</p></div>
          </div>
        </section>

        {drafts.map((draft, index) => {
          const selected = rows.find(
            (r) => r.ingredientId === draft.ingredientId
          );
          const unit = selected?.unit ?? "";
          const pricePlaceholder =
            canSetPrice && selected && selected.price > 0
              ? String(selected.price)
              : "0";
          const options = optionsFor(draft);
          const rowId = `${formId}-${draft.key}`;
          const qty = parseDecimal(draft.qty);
          const invalidQty = Boolean(draft.qty.trim()) && (qty === null || qty <= 0);
          const invalidPrice = canSetPrice && showPriceErrors && hasInvalidPrice(draft);
          const now = selected?.hasLevel ? selected.qty : 0;
          const after = now + (qty != null && qty > 0 ? qty : 0);
          const toMin = selected && selected.min > now ? Math.round((selected.min - now) * 1000) / 1000 : 0;
          const step = stepFor(unit);
          const lineLabel = t.restockLine.replace("{n}", String(index + 1));
          const bump = (delta: number) => {
            const base = qty != null && qty > 0 ? qty : 0;
            const next = Math.max(0, Math.round((base + delta) * 1000) / 1000);
            updateDraft(draft.key, { qty: next > 0 ? String(next).replace(".", ",") : "" });
          };

          return (
            <article key={draft.key} className="rs-card" aria-labelledby={`${rowId}-title`}>
              <header className="rs-card-head">
                <span id={`${rowId}-title`} className="rs-num">{lineLabel}</span>
                <button
                  type="button"
                  aria-label={`${sr.common.delete}: ${selected?.name ?? lineLabel}`}
                  className={cn("icon-btn", drafts.length <= 1 && "invisible pointer-events-none")}
                  disabled={drafts.length <= 1}
                  onClick={() => removeRow(draft.key)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </header>

              <div className="grid gap-1.5">
                <label htmlFor={`${rowId}-ingredient`} className="ing-label">{t.restockIngredient}</label>
                <Combobox
                  id={`${rowId}-ingredient`}
                  options={options.map((row) => ({ value: row.ingredientId, label: row.name }))}
                  value={draft.ingredientId}
                  onValueChange={(next) =>
                    updateDraft(draft.key, {
                      ingredientId: next,
                      price: "",
                      location: rows.find((row) => row.ingredientId === next)?.location ?? "",
                    })
                  }
                />
                {selected ? (
                  <p className="ing-hint">
                    {t.restockNow}:{" "}
                    {selected.hasLevel ? `${formatQty(selected.qty)} ${selected.unit}` : "—"}
                    {selected.min > 0 ? ` · ${t.buyMin} ${formatQty(selected.min)} ${selected.unit}` : null}
                  </p>
                ) : null}
              </div>

              <div className="rs-grid">
                <div className="grid content-start gap-1.5">
                  <label htmlFor={`${rowId}-qty`} className="ing-label">{t.restockQty}</label>
                  <div className="ing-field" data-invalid={invalidQty || undefined}>
                    <button type="button" className="ing-step" aria-label={t.restockDec} disabled={!qty || qty <= 0} onClick={() => bump(-step)}>
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <input
                      id={`${rowId}-qty`}
                      aria-invalid={invalidQty || undefined}
                      aria-describedby={invalidQty ? `${rowId}-qty-error` : undefined}
                      className="min-w-0 flex-1 px-2 text-center font-semibold"
                      inputMode="decimal"
                      value={draft.qty}
                      placeholder="0"
                      onChange={(e) => updateDraft(draft.key, { qty: e.target.value })}
                    />
                    {unit ? <span className="ing-addon">{unit}</span> : null}
                    <button type="button" className="ing-step" aria-label={t.restockInc} onClick={() => bump(step)}>
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  {toMin > 0 ? (
                    <button type="button" className="ing-chip self-start" onClick={() => updateDraft(draft.key, { qty: String(toMin).replace(".", ",") })}>
                      {t.restockToMin} · +{formatQty(toMin)} {unit}
                    </button>
                  ) : null}
                  {invalidQty ? <p id={`${rowId}-qty-error`} role="alert" className="text-xs text-danger">{t.restockQtyError}</p> : null}
                </div>

                <div className="grid content-start gap-1.5">
                  <label htmlFor={`${rowId}-price`} className="ing-label">{t.restockPrice}</label>
                  {canSetPrice ? (
                    <div className="ing-field" data-invalid={invalidPrice || undefined}>
                      <input
                        id={`${rowId}-price`}
                        aria-invalid={invalidPrice || undefined}
                        aria-describedby={invalidPrice ? `${rowId}-price-error` : undefined}
                        className="min-w-0 flex-1 px-3 text-right font-semibold"
                        inputMode="decimal"
                        placeholder={pricePlaceholder}
                        value={draft.price}
                        onChange={(e) => updateDraft(draft.key, { price: e.target.value })}
                      />
                      <span className="ing-addon">din{unit ? ` / ${unit}` : ""}</span>
                    </div>
                  ) : (
                    <div className="ing-field rs-locked">
                      <input
                        id={`${rowId}-price`}
                        className="min-w-0 flex-1 px-3"
                        value=""
                        placeholder={t.restockPricePh}
                        disabled
                        aria-describedby={`${formId}-price-locked`}
                      />
                      <span className="ing-addon"><Lock className="size-4" aria-hidden="true" /></span>
                    </div>
                  )}
                  {invalidPrice ? <p id={`${rowId}-price-error`} role="alert" className="text-xs text-danger">{t.restockPriceError}</p> : null}
                </div>
              </div>

              <div className="grid gap-1.5">
                <p id={`${rowId}-loc`} className="ing-label">{t.restockWhere}</p>
                <div className="rs-loc" role="radiogroup" aria-labelledby={`${rowId}-loc`}>
                  {(["", ...STORAGE_LOCATIONS] as const).map((loc) => (
                    <button
                      key={loc || "none"}
                      type="button"
                      role="radio"
                      aria-checked={draft.location === loc}
                      className="ing-chip"
                      onClick={() => updateDraft(draft.key, { location: loc })}
                    >
                      {loc ? <MapPin className="size-3.5" aria-hidden="true" /> : null}
                      {loc ? t.locations[loc] : t.locationNone}
                    </button>
                  ))}
                </div>
              </div>

              {selected && qty != null && qty > 0 ? (
                <p className="rs-after">
                  <span>{t.restockAfter}</span>
                  <b className="tabular-nums">{formatQty(now)} → {formatQty(after)} {unit}</b>
                </p>
              ) : null}
            </article>
          );
        })}

        <button
          type="button"
          className="restock-add"
          onClick={addRow}
          disabled={!canAddAnotherRow}
        >
          <Plus className="size-4" aria-hidden="true" />
          {t.restockAddRow}
        </button>

        {!canSetPrice ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-text-2">
            <LockChip plan={minPlanFor("stockRestock") ?? "pro"} />
            <span id={`${formId}-price-locked`}>{t.restockPriceLocked}</span>
            <button
              type="button"
              onClick={goUpgrade}
              className="font-semibold text-accent hover:text-accent-hover"
            >
              {t.restockUpgrade}
            </button>
          </p>
        ) : null}

        {!canAddNew ? (
          <p className="text-sm text-text-2">{t.overLimitBanner}</p>
        ) : null}

        {!canAddAnotherRow && drafts.length > 0 ? (
          <p className="text-sm text-text-3">{t.restockNoMore}</p>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
