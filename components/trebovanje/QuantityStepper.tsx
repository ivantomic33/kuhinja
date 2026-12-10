"use client";

import { Minus, Plus } from "lucide-react";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { formatQty } from "@/lib/stock/math";
import { stepQty } from "@/lib/trebovanje/qty-step";

/** − / input / unit / + . The text stays free-form (decimal comma); buttons and ↑/↓ snap to unit steps. */
export function QuantityStepper({ name, unit, qty, text, onText }: {
  name: string;
  unit: string;
  /** Parsed quantity (0 when the text is empty or invalid). */
  qty: number;
  text: string;
  onText: (next: string) => void;
}) {
  const invalid = qty <= 0;
  const step = (dir: 1 | -1) => onText(formatQty(stepQty(qty, unit, dir)));
  return (
    <div className="treb-step" data-invalid={invalid || undefined}>
      <button
        type="button"
        className="treb-step-btn focus-ring"
        aria-label={t.qtyMinus.replace("{name}", name)}
        onClick={() => step(-1)}
        disabled={invalid}
      >
        <Minus aria-hidden="true" />
      </button>
      <label className="treb-step-field">
        <span className="sr-only">{t.qtyLabel.replace("{name}", name)}</span>
        <input
          className="treb-step-input tabular-nums"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalid || undefined}
          value={text}
          onChange={(e) => onText(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        <span className="treb-step-unit" aria-hidden="true">{unit}</span>
      </label>
      <button
        type="button"
        className="treb-step-btn focus-ring"
        aria-label={t.qtyPlus.replace("{name}", name)}
        onClick={() => step(1)}
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}
