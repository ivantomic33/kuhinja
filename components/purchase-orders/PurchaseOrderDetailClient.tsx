"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { AlertTriangle, Check, CheckCheck, FileText, Minus, PackageCheck, Plus, Send } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";
import { formatDin } from "@/lib/utils/format";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { receivePurchaseOrder } from "@/lib/purchase-orders/actions";
import { SendOrderSheet } from "./SendOrderSheet";

export type DetailItem = {
  id: string;
  ingredient_name_snapshot: string;
  unit: string;
  qty_ordered: number;
  qty_received: number | null;
  unit_price_received: number | null;
  catalog_price?: number;
};

type Line = {
  itemId: string;
  name: string;
  unit: string;
  qtyOrdered: number;
  qtyReceived: number;
  unitPrice: number | null;
  catalogPrice: number;
  already: boolean;
};

const fmtQty = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const stepFor = (unit: string) => (/^(kom|pak|kut|fl)/i.test(unit) ? 1 : 0.5);

function lineState(line: Line): { tone: "ok" | "warn" | "over" | "miss"; label: string } {
  const diff = Math.round((line.qtyReceived - line.qtyOrdered) * 1000) / 1000;
  if (line.qtyReceived <= 0 && line.qtyOrdered > 0) return { tone: "miss", label: P.rcvMissing };
  if (diff === 0) return { tone: "ok", label: P.rcvOk };
  if (diff < 0) return { tone: "warn", label: P.rcvShort.replace("{n}", `${fmtQty(-diff)} ${line.unit}`) };
  return { tone: "over", label: P.rcvOver.replace("{n}", `${fmtQty(diff)} ${line.unit}`) };
}

const toneClass = {
  ok: "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success-text",
  warn: "border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning-text",
  over: "border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent",
  miss: "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger-text",
} as const;

const stepBtn =
  "focus-ring inline-flex size-11 shrink-0 items-center justify-center text-text-2 hover:bg-surface-3 hover:text-text disabled:opacity-40 [&_svg]:size-4";

export function PurchaseOrderDetailClient({
  orderId,
  status,
  number,
  supplierName,
  items,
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
  const { toast } = useToast();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [confirmOver, setConfirmOver] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>(() =>
    items.map((item) => ({
      itemId: item.id,
      name: item.ingredient_name_snapshot,
      unit: item.unit,
      qtyOrdered: item.qty_ordered,
      qtyReceived: item.qty_received ?? item.qty_ordered,
      unitPrice: item.unit_price_received,
      catalogPrice: item.catalog_price ?? 0,
      already: item.qty_received != null,
    })),
  );

  const canReceive = status !== "primljeno";
  const editable = lines.filter((line) => !line.already);
  const overReceive = editable.some((line) => line.qtyReceived > line.qtyOrdered);
  const complete = lines.filter((line) => lineState(line).tone === "ok").length;
  const total = lines.reduce((sum, line) => sum + (line.unitPrice ?? line.catalogPrice) * line.qtyReceived, 0);

  function patch(index: number, next: Partial<Line>) {
    setConfirmOver(false);
    setReceiveError(null);
    setLines((prev) => prev.map((row, i) => (i === index ? { ...row, ...next } : row)));
  }

  function allAsOrdered() {
    setConfirmOver(false);
    setLines((prev) => prev.map((row) => (row.already ? row : { ...row, qtyReceived: row.qtyOrdered })));
  }

  function receive(force = false) {
    setReceiveError(null);
    if (overReceive && !force) {
      setConfirmOver(true);
      return;
    }
    setConfirmOver(false);
    startTransition(async () => {
      const result = await receivePurchaseOrder({
        orderId,
        lines: editable.map((line) => ({
          itemId: line.itemId,
          qtyReceived: line.qtyReceived,
          unitPrice: line.unitPrice != null && line.unitPrice > 0 ? Number(line.unitPrice.toFixed(2)) : null,
        })),
      });
      if ("error" in result) {
        setReceiveError(result.error.message);
        return;
      }
      toast(P.rcvSaved, "success");
      router.push("/purchase-orders");
      router.refresh();
    });
  }

  const busy = pending || !canReceive;

  return (
    <div className="space-y-4">
      <section data-spotlight className="tb-cd fx-spot-border overflow-hidden" aria-labelledby={`${formId}-title`}>
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="tb-ic" aria-hidden="true"><PackageCheck /></span>
            <div className="min-w-0">
              <h2 id={`${formId}-title`} className="text-base font-semibold tracking-tight text-text">
                {canReceive ? P.rcvTitle : P.rcvDoneTitle}
              </h2>
              <p className="mt-0.5 text-ui-xs text-text-3">{canReceive ? P.rcvLead : `#${number} · ${supplierName ?? P.noSupplier}`}</p>
            </div>
          </div>
          {canReceive && editable.length > 0 ? (
            <PrimaryButton size="sm" variant="outline" leftIcon={<CheckCheck aria-hidden="true" />} disabled={pending} onClick={allAsOrdered}>
              {P.rcvAllAsOrdered}
            </PrimaryButton>
          ) : null}
        </header>

        <div className="px-4 pt-3 sm:px-5" aria-live="polite">
          <div className="flex items-center justify-between gap-2 text-ui-xs text-text-3">
            <span>{P.rcvProgress.replace("{done}", String(complete)).replace("{total}", String(lines.length))}</span>
            <span className="tabular-nums">{lines.length ? Math.round((complete / lines.length) * 100) : 0}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <div
              className="h-full rounded-full bg-accent motion-safe:transition-[width] motion-safe:duration-300"
              style={{ width: `${lines.length ? (complete / lines.length) * 100 : 0}%` }}
            />
          </div>
        </div>

        <ul className="grid gap-2 p-3 sm:p-4">
          {lines.map((line, index) => {
            const state = lineState(line);
            const disabled = busy || line.already;
            const step = stepFor(line.unit);
            return (
              <li
                key={line.itemId}
                className={cn(
                  "grid gap-3 rounded-[14px] border border-border bg-surface-2/60 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4",
                  state.tone === "over" && "border-[color-mix(in_srgb,var(--accent)_45%,var(--border))]",
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="truncate text-ui-md font-semibold text-text">{line.name}</b>
                    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", toneClass[state.tone])}>
                      {state.tone === "ok" ? <Check className="size-3" aria-hidden="true" /> : null}
                      {line.already ? P.rcvLocked : state.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-ui-xs text-text-3">
                    {P.rcvOrdered}: <span className="tabular-nums text-text-2">{fmtQty(line.qtyOrdered)} {line.unit}</span>
                  </p>
                </div>

                <div className="grid gap-1">
                  <label htmlFor={`${formId}-qty-${line.itemId}`} className="text-[11px] font-semibold uppercase tracking-wide text-text-3">
                    {P.rcvReceived} ({line.unit})
                  </label>
                  <div className="flex h-11 items-stretch overflow-hidden rounded-[10px] border border-border-strong bg-surface">
                    <button
                      type="button"
                      className={stepBtn}
                      aria-label={`${P.rcvDec}: ${line.name}`}
                      disabled={disabled || line.qtyReceived <= 0}
                      onClick={() => patch(index, { qtyReceived: Math.max(0, Math.round((line.qtyReceived - step) * 1000) / 1000) })}
                    >
                      <Minus aria-hidden="true" />
                    </button>
                    <input
                      id={`${formId}-qty-${line.itemId}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className="w-20 min-w-0 border-x border-border bg-transparent text-center font-semibold tabular-nums text-text outline-none focus-visible:bg-surface-2"
                      disabled={disabled}
                      value={line.qtyReceived}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        patch(index, { qtyReceived: Number.isFinite(value) && value >= 0 ? value : 0 });
                      }}
                    />
                    <button
                      type="button"
                      className={stepBtn}
                      aria-label={`${P.rcvInc}: ${line.name}`}
                      disabled={disabled}
                      onClick={() => patch(index, { qtyReceived: Math.round((line.qtyReceived + step) * 1000) / 1000 })}
                    >
                      <Plus aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-1">
                  <label htmlFor={`${formId}-price-${line.itemId}`} className="text-[11px] font-semibold uppercase tracking-wide text-text-3">
                    {P.rcvPrice} <span className="normal-case tracking-normal text-text-3/80">({P.rcvPriceHint})</span>
                  </label>
                  <div className="flex h-11 items-center overflow-hidden rounded-[10px] border border-border-strong bg-surface focus-within:border-accent">
                    <input
                      id={`${formId}-price-${line.itemId}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      placeholder={line.catalogPrice ? String(line.catalogPrice) : "0"}
                      className="w-24 min-w-0 flex-1 bg-transparent px-3 text-right font-semibold tabular-nums text-text outline-none sm:w-28"
                      disabled={disabled}
                      value={line.unitPrice ?? ""}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const value = Number(raw);
                        patch(index, { unitPrice: raw === "" || !Number.isFinite(value) ? null : value });
                      }}
                    />
                    <span className="pr-3 text-ui-xs font-semibold text-text-3">din</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {confirmOver ? (
          <div role="alertdialog" aria-labelledby={`${formId}-over`} className="mx-3 mb-3 flex flex-wrap items-start gap-3 rounded-[14px] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] p-3 sm:mx-4">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p id={`${formId}-over`} className="text-ui-sm font-semibold text-text">{P.rcvOverTitle}</p>
              <p className="text-ui-xs text-text-2">{P.rcvOverText}</p>
            </div>
            <div className="flex gap-2">
              <PrimaryButton size="sm" variant="ghost" onClick={() => setConfirmOver(false)}>{P.rcvOverNo}</PrimaryButton>
              <PrimaryButton size="sm" loading={pending} onClick={() => receive(true)}>{P.rcvOverYes}</PrimaryButton>
            </div>
          </div>
        ) : null}

        {receiveError ? (
          <p role="alert" className="mx-4 mb-3 text-ui-sm text-danger-text sm:mx-5">{receiveError}</p>
        ) : null}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-[color-mix(in_srgb,var(--card-2)_55%,transparent)] px-4 py-3 sm:px-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-3">{P.rcvTotal}</p>
            <p className="text-xl font-bold tabular-nums text-text">{formatDin(total)} <span className="text-ui-sm font-semibold text-text-3">din</span></p>
          </div>
          {canReceive && editable.length > 0 ? (
            <PrimaryButton className={cn("fx-shine w-full sm:w-auto", fx.cta)} leftIcon={<PackageCheck aria-hidden="true" />} loading={pending && !confirmOver} onClick={() => receive()}>
              {P.rcvConfirm}
            </PrimaryButton>
          ) : null}
        </footer>
      </section>

      <section data-spotlight className="tb-cd fx-spot-border flex flex-wrap items-center justify-between gap-3 p-4">
        <small className="text-text-muted">{status === "nacrt" ? P.detailFooter : `#${number} · ${supplierName ?? P.noSupplier}`}</small>
        <div className="flex flex-wrap gap-2">
          <a
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-border-strong px-4 font-semibold text-text no-underline hover:bg-surface-2 [&_svg]:size-4"
            href={`/api/purchase-orders/${orderId}/pdf`}
          >
            <FileText aria-hidden="true" />{P.pdf}
          </a>
          <PrimaryButton
            variant={status === "nacrt" ? "primary" : "secondary"}
            className={status === "nacrt" ? cn("fx-shine", fx.cta) : undefined}
            leftIcon={<Send aria-hidden="true" />}
            onClick={() => setSendOpen(true)}
          >
            {P.send}
          </PrimaryButton>
        </div>
      </section>

      <SendOrderSheet orderId={sendOpen ? orderId : null} orderNumber={number} status={status} onClose={() => setSendOpen(false)} />
    </div>
  );
}
