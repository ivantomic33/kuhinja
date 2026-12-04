"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import {
  getPurchaseOrderText,
  markPurchaseOrderCopied,
  receivePurchaseOrder,
} from "@/lib/purchase-orders/actions";

export type DetailItem = {
  id: string;
  ingredient_name_snapshot: string;
  unit: string;
  qty_ordered: number;
  qty_received: number | null;
  unit_price_received: number | null;
};

export function PurchaseOrderDetailClient({
  orderId,
  status,
  number,
  supplierName,
  supplierEmail,
  items,
  emailEnabled,
}: {
  orderId: string;
  status: string;
  number: number;
  supplierName: string | null;
  supplierEmail: string | null;
  items: DetailItem[];
  emailEnabled: boolean;
}) {
  const router = useRouter();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [receiveError, setReceiveError] = useState<{ message: string; validation: boolean } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lines, setLines] = useState(
    () =>
      items.map((item) => ({
        itemId: item.id,
        qtyReceived: item.qty_received ?? item.qty_ordered,
        unitPrice: item.unit_price_received,
        qtyOrdered: item.qty_ordered,
        name: item.ingredient_name_snapshot,
        unit: item.unit,
        already: item.qty_received != null,
      })),
  );

  const immutable = status === "poslato" || status === "primljeno";
  const canReceive = status !== "primljeno";

  const overReceive = useMemo(
    () => lines.some((line) => line.qtyReceived > line.qtyOrdered),
    [lines],
  );

  function copyText(markSent: boolean) {
    setError(null);
    setReceiveError(null);
    setMessage(null);
    startTransition(async () => {
      const textResult = await getPurchaseOrderText({ orderId });
      if ("error" in textResult) {
        setError(textResult.error.message);
        return;
      }
      try {
        await navigator.clipboard.writeText(textResult.data.text);
      } catch {
        setError("Kopiranje nije uspelo.");
        return;
      }
      if (markSent && status === "nacrt") {
        const sent = await markPurchaseOrderCopied({
          orderId,
          sentTo: "clipboard",
        });
        if ("error" in sent) {
          setError(sent.error.message);
          return;
        }
      }
      setMessage(
        textResult.data.waLink
          ? `Kopirano. WhatsApp: ${textResult.data.waLink}`
          : "Tekst narudžbenice je kopiran.",
      );
      router.refresh();
    });
  }

  function receive() {
    setError(null);
    setReceiveError(null);
    setMessage(null);
    if (overReceive) {
      const ok = window.confirm(
        "Neke količine su veće od naručenih. Potvrdi višak.",
      );
      if (!ok) return;
    }
    startTransition(async () => {
      const result = await receivePurchaseOrder({
        orderId,
        lines: lines
          .filter((line) => !line.already)
          .map((line) => ({
            itemId: line.itemId,
            qtyReceived: line.qtyReceived,
            unitPrice:
              line.unitPrice != null && line.unitPrice > 0
                ? Number(line.unitPrice.toFixed(2))
                : null,
          })),
      });
      if ("error" in result) {
        setReceiveError({ message: result.error.message, validation: result.error.code === "VALIDATION_ERROR" });
        return;
      }
      setMessage(`Prijem sačuvan · status ${result.data.status}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      {message ? <p role="status" className="text-sm text-text">{message}</p> : null}

      <div data-spotlight className="tb-cd fx-spot-border overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-border bg-[color-mix(in_srgb,var(--card-2)_60%,transparent)] text-text-muted">
            <tr>
              <th className="px-3 py-2">Sastojak</th>
              <th className="px-3 py-2">Naručeno</th>
              <th className="px-3 py-2">Primljeno</th>
              <th className="px-3 py-2">Cena / jed.</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={line.itemId} className="border-t border-border/70 hover:bg-surface-2 motion-safe:transition-colors motion-safe:duration-150">
                <td className="px-3 py-2">
                  {line.name}{" "}
                  <span className="text-text-muted">({line.unit})</span>
                </td>
                <td className="px-3 py-2 tabular-nums">{line.qtyOrdered}</td>
                <td className="px-3 py-2">
                  <label htmlFor={`${formId}-qty-${line.itemId}`} className="field-label">Primljeno</label>
                  <input
                    id={`${formId}-qty-${line.itemId}`}
                    aria-label={`Primljeno: ${line.name}`}
                    aria-describedby={receiveError?.validation ? `${formId}-receive-error` : undefined}
                    type="number"
                    min={0}
                    step="0.0001"
                    className="w-28 rounded-md border border-border bg-surface-2 px-2 py-1 tabular-nums"
                    disabled={!canReceive || line.already || pending}
                    value={line.qtyReceived}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                qtyReceived: Number.isFinite(value)
                                  ? value
                                  : 0,
                              }
                            : row,
                        ),
                      );
                    }}
                  />
                </td>
                <td className="px-3 py-2">
                  <label htmlFor={`${formId}-price-${line.itemId}`} className="field-label">Cena / jed. (opciono)</label>
                  <input
                    id={`${formId}-price-${line.itemId}`}
                    aria-label={`Cena / jed. (opciono): ${line.name}`}
                    aria-describedby={receiveError?.validation ? `${formId}-receive-error` : undefined}
                    type="number"
                    min={0}
                    step="0.01"
                    className="w-28 rounded-md border border-border bg-surface-2 px-2 py-1 tabular-nums"
                    disabled={!canReceive || line.already || pending}
                    value={line.unitPrice ?? ""}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                unitPrice:
                                  raw === ""
                                    ? null
                                    : Number.isFinite(Number(raw))
                                      ? Number(raw)
                                      : null,
                              }
                            : row,
                        ),
                      );
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {receiveError ? (
        <p id={`${formId}-receive-error`} role="alert" className="text-sm text-danger-text">{receiveError.message}</p>
      ) : null}
      {canReceive ? (
        <PrimaryButton
          className={cn("fx-shine", fx.cta)}
          loading={pending}
          onClick={receive}
          aria-describedby={receiveError ? `${formId}-receive-error` : undefined}
        >
          Potvrdi prijem
        </PrimaryButton>
      ) : null}

      <section data-spotlight className="tb-cd fx-spot-border flex flex-wrap items-center justify-between gap-3 p-4">
        <small className="text-text-muted">{immutable ? `#${number} · ${supplierName ?? P.noSupplier}` : P.detailFooter}</small>
        <div className="flex flex-wrap gap-2">
          <a
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-border-strong px-4 font-semibold text-text no-underline hover:bg-surface-2"
            href={`/api/purchase-orders/${orderId}/pdf`}
          >
            {P.pdf}
          </a>
          <PrimaryButton variant="secondary" disabled={pending} onClick={() => copyText(false)}>{P.copyText}</PrimaryButton>
          {status === "nacrt" ? (
            <PrimaryButton className={cn("fx-shine", fx.cta)} disabled={pending} loading={pending} onClick={() => copyText(true)}>{P.copyAndSend}</PrimaryButton>
          ) : null}
          {emailEnabled && supplierEmail ? null : (
            <span className="sr-only">{emailEnabled ? "Dobavljač nema e-poštu" : "Servis za e-poštu nije podešen"}</span>
          )}
        </div>
      </section>
    </div>
  );
}
