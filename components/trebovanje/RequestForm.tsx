"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Combobox } from "@/components/ui/Combobox";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { parseDecimal } from "@/lib/domain/parse";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { createStockRequest } from "@/lib/trebovanje/actions";
import { NEEDED_BY, type CookIngredientOption, type NeededBy } from "@/lib/trebovanje/types";
import { cn } from "@/lib/utils/cn";

/** "Šta ti treba?" form: cook card and šef "Dodaj stavku" modal (§9.7). */
export function RequestForm({
  options,
  submitLabel,
  onSent,
  onCancel,
  footer,
  wide = false,
}: {
  options: CookIngredientOption[];
  submitLabel: string;
  onSent: () => void;
  onCancel?: () => void;
  footer?: string;
  /** Card layout (mockup 26): 2×2 fields, footer bar across the card. */
  wide?: boolean;
}) {
  const id = useId();
  const [ingredientId, setIngredientId] = useState("");
  const [qty, setQty] = useState("");
  const [neededBy, setNeededBy] = useState<NeededBy>("sutra_ujutru");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const items = useMemo(() => options.map((o) => ({ value: o.id, label: o.name })), [options]);
  const selected = options.find((o) => o.id === ingredientId) ?? null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = parseDecimal(qty);
    if (!selected || amount == null || amount <= 0 || amount > 100000) {
      setError(t.invalidRequest);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await createStockRequest({
      ingredientId: selected.id,
      qty: amount,
      neededBy,
      reason: reason.trim() || null,
    }).catch(() => null);
    setBusy(false);
    if (!result || "error" in result) {
      setError(result && "error" in result ? result.error.message : t.sendError);
      return;
    }
    setIngredientId("");
    setQty("");
    setReason("");
    setNeededBy("sutra_ujutru");
    onSent();
  }

  return (
    <form className="grid gap-3" onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
      <div className={cn("grid content-start gap-1", !wide && "sm:col-span-2")}>
        <label htmlFor={`${id}-ing`} className="text-ui-sm font-medium text-text-2">{t.fieldIngredient}</label>
        <Combobox
          id={`${id}-ing`}
          options={items}
          value={ingredientId}
          onValueChange={setIngredientId}
          placeholder={t.fieldIngredientPlaceholder}
          required
        />
      </div>
        <div className="grid content-start gap-1">
          <label htmlFor={`${id}-qty`} className="text-ui-sm font-medium text-text-2">{t.fieldQty}</label>
          <div className="flex items-center gap-2">
            <input
              id={`${id}-qty`}
              className="field-control tabular-nums"
              inputMode="decimal"
              placeholder="0"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
            />
            <span className="min-w-8 text-ui-sm text-text-3">{selected?.unit ?? ""}</span>
          </div>
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-when`} className="text-ui-sm font-medium text-text-2">{t.fieldNeededBy}</label>
          <select
            id={`${id}-when`}
            className="field-control"
            value={neededBy}
            onChange={(e) => setNeededBy(e.target.value as NeededBy)}
          >
            {NEEDED_BY.map((value) => (
              <option key={value} value={value}>{t.neededBy[value]}</option>
            ))}
          </select>
        </div>
      <div className={cn("grid content-start gap-1", !wide && "sm:col-span-2")}>
        <label htmlFor={`${id}-reason`} className="text-ui-sm font-medium text-text-2">{t.fieldReason}</label>
        <input
          id={`${id}-reason`}
          className="field-control"
          maxLength={200}
          placeholder={t.reasonPlaceholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      </div>
      {error ? <p role="alert" className="text-ui-sm text-danger">{error}</p> : null}
      <div className={cn("flex flex-wrap items-center justify-between gap-3", wide && "-mx-[18px] -mb-4 mt-1 border-t border-[var(--line)] px-[18px] py-3 max-[719px]:-mx-3.5 max-[719px]:px-3.5")}>
        {footer ? <p className="text-ui-sm text-text-3">{footer}</p> : <span />}
        <div className="flex gap-2 max-[719px]:w-full">
          {onCancel ? (
            <PrimaryButton type="button" variant="outline" onClick={onCancel}>{t.cancel}</PrimaryButton>
          ) : null}
          <PrimaryButton type="submit" loading={busy} leftIcon={wide ? <Send aria-hidden="true" /> : undefined} className="max-[719px]:flex-1">{submitLabel}</PrimaryButton>
        </div>
      </div>
    </form>
  );
}
