"use client";

import { X } from "lucide-react";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { rowEstimate } from "@/lib/trebovanje/list";
import type { ShoppingRow } from "@/lib/trebovanje/types";
import { approxDin } from "./approx";
import { QuantityStepper } from "./QuantityStepper";
import { StockBadge } from "./StockBadge";

export function RequisitionItemRow({ row, qty, qtyText, selectable, selected, onToggle, onQtyText, onRemove }: {
  row: ShoppingRow;
  qty: number;
  qtyText: string;
  /** False without the purchase-orders entitlement: a plain list, no checkboxes. */
  selectable: boolean;
  selected: boolean;
  onToggle: (on: boolean) => void;
  onQtyText: (next: string) => void;
  onRemove?: () => void;
}) {
  const checkId = `treb-c-${row.ingredientId}`;
  const priced = row.price > 0;
  const meta = [row.automatic ? t.automatic : null, ...row.requesterNames, ...row.reasons].filter(Boolean).join(" · ");
  const name = (
    <>
      {row.urgent ? <span className="treb-dot" aria-hidden="true" /> : null}
      <span className="truncate">{row.name}</span>
      {row.urgent ? <span className="sr-only">, {t.urgent}</span> : null}
    </>
  );

  return (
    <li className="treb-i" data-off={(selectable && !selected) || undefined} data-urgent={row.urgent || undefined}>
      {selectable ? (
        <label className="treb-i-check print:hidden" htmlFor={checkId}>
          <input
            id={checkId}
            type="checkbox"
            className="treb-check"
            checked={selected}
            onChange={(e) => onToggle(e.target.checked)}
          />
        </label>
      ) : null}

      <div className="treb-i-main">
        {selectable ? (
          <label htmlFor={checkId} className="treb-i-name">{name}</label>
        ) : (
          <p className="treb-i-name">{name}</p>
        )}
        <div className="treb-i-meta">
          <StockBadge onHand={row.onHand} min={row.min} unit={row.unit} />
          {meta ? <span className="truncate">{meta}</span> : null}
        </div>
      </div>

      <div className="treb-i-side">
        <span className="treb-i-est tabular-nums" title={priced ? undefined : t.noPriceHint}>
          {approxDin(rowEstimate(row, qty))}
          {priced ? null : <span className="sr-only">{t.noPriceHint}</span>}
        </span>
        <QuantityStepper name={row.name} unit={row.unit} qty={qty} text={qtyText} onText={onQtyText} />
        {onRemove ? (
          <button
            type="button"
            className="icon-btn treb-i-x focus-ring print:hidden"
            aria-label={t.removeRequest.replace("{name}", row.name)}
            onClick={onRemove}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : <span className="treb-i-x" aria-hidden="true" />}
      </div>
    </li>
  );
}
