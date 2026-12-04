"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { ClipboardList, Copy, FileText, PackageCheck, Plus, Search, Send, Truck } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { monthLocative } from "@/lib/ingredients/meta";
import { getPurchaseOrderText, markPurchaseOrderCopied, createPurchaseOrderDraft } from "@/lib/purchase-orders/actions";
import { matchesPoSearch, type PoStatus } from "@/lib/purchase-orders/list-view";
import { formatDin } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { PoPage } from "./PoHero";

export type PoListRow = {
  id: string;
  number: number;
  status: PoStatus;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  supplierName: string | null;
  itemCount: number;
  amount: number;
  /** Items for the desktop detail panel. */
  lines?: Array<{ name: string; unit: string; qty: number; price: number; amount: number }>;
};

const din = { format: formatDin };
const day = new Intl.DateTimeFormat("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Belgrade" });
const fmtDay = (iso: string) => day.format(new Date(iso)).replaceAll(" ", "");
const qtyFmt = new Intl.NumberFormat("sr-RS", { maximumFractionDigits: 3 });
const DESKTOP = "(min-width: 64rem)";

const STATUS_CHIP: Record<PoStatus, { tone: "neutral" | "warn" | "ok"; label: string }> = {
  nacrt: { tone: "neutral", label: P.statusDraft },
  poslato: { tone: "warn", label: P.statusSent },
  primljeno: { tone: "ok", label: P.statusReceived },
};

function subLine(row: PoListRow): string {
  if (row.status === "primljeno" && row.receivedAt) return P.received.replace("{date}", fmtDay(row.receivedAt));
  if (row.status === "poslato" && row.sentAt) return P.sent.replace("{date}", fmtDay(row.sentAt));
  return P.created.replace("{date}", fmtDay(row.createdAt));
}

/** Narudžbenice list (§9.8): 3 KPIs, `?status=` chips, search, row actions. */
export function PurchaseOrdersClient({
  workspaceId,
  rows,
  kpis,
  month,
  initialStatus,
  initialQuery,
  loadError,
}: {
  workspaceId: string | null;
  rows: PoListRow[];
  kpis: { drafts: number; draftAmount: number; awaiting: number; receivedAmount: number };
  month: string;
  initialStatus: PoStatus | null;
  initialQuery: string;
  loadError: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const searchId = useId();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<PoStatus | null>(initialStatus);
  const [query, setQuery] = useState(initialQuery);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = useMemo(
    () => rows.filter((row) => (!status || row.status === status) && matchesPoSearch(row, query)),
    [rows, status, query],
  );

  function syncUrl(next: { status?: PoStatus | null; q?: string }) {
    const url = new URL(window.location.href);
    const s = next.status === undefined ? status : next.status;
    const q = next.q === undefined ? query : next.q;
    if (s) url.searchParams.set("status", s); else url.searchParams.delete("status");
    if (q.trim()) url.searchParams.set("q", q.trim()); else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  function pickStatus(next: PoStatus | null) {
    setStatus(next);
    syncUrl({ status: next });
  }

  function newDraft() {
    if (!workspaceId) return;
    setError(null);
    startTransition(async () => {
      const result = await createPurchaseOrderDraft({ workspaceId, sourceAlerts: true, sourceTrebovanje: false });
      if ("error" in result) { setError(result.error.message); return; }
      router.refresh();
      if (result.data.orderIds[0]) router.push(`/purchase-orders/${result.data.orderIds[0]}`);
    });
  }

  function send(row: PoListRow) {
    setError(null);
    startTransition(async () => {
      const text = await getPurchaseOrderText({ orderId: row.id });
      if ("error" in text) { setError(text.error.message); return; }
      try {
        await navigator.clipboard.writeText(text.data.text);
      } catch {
        setError(P.copyFailed);
        return;
      }
      const sent = await markPurchaseOrderCopied({ orderId: row.id, sentTo: "clipboard" });
      if ("error" in sent) { setError(sent.error.message); return; }
      toast(P.copied, "success");
      router.refresh();
    });
  }

  const empty = rows.length === 0 && !loadError;
  const selected = visible.find((row) => row.id === selectedId) ?? visible[0] ?? null;
  const counts: Record<string, number> = {
    all: rows.length,
    nacrt: rows.filter((row) => row.status === "nacrt").length,
    poslato: rows.filter((row) => row.status === "poslato").length,
    primljeno: rows.filter((row) => row.status === "primljeno").length,
  };
  const chips: Array<[PoStatus | null, string]> = [[null, P.chipAll], ["nacrt", P.chipDraft], ["poslato", P.chipSent], ["primljeno", P.chipReceived]];

  return (
    <PoPage
      title={P.title}
      pill={kpis.drafts > 0 ? `${P.kpiDrafts}: ${kpis.drafts}` : kpis.awaiting > 0 ? `${P.kpiAwaiting}: ${kpis.awaiting}` : null}
      lead={`${P.lead1} · ${P.lead2}`}
      actions={empty ? (
        <Link href="/trebovanje" className={cn("fx-shine focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 font-semibold no-underline", fx.cta)}>
          <ClipboardList className="size-4" aria-hidden="true" />{P.makeFromTrebovanje}
        </Link>
      ) : (
        <>
          <PrimaryButton className={cn("fx-shine", fx.cta)} leftIcon={<Plus aria-hidden="true" />} loading={pending} disabled={!workspaceId} onClick={newDraft}>{P.newOrder}</PrimaryButton>
          <Link href="/trebovanje" className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-border-strong px-4 font-semibold text-text no-underline hover:bg-surface-2">
            <ClipboardList className="size-4" aria-hidden="true" />{P.fromTrebovanje}
          </Link>
        </>
      )}
    >

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      {/* Ivan 01.12.: same layout without data — KPIs and filters stay; the empty state sits in the list card. */}
      <>
          <div className={cn("stock-kpis stock-kpis-3", fx.kpis)}>
            <KpiCard label={P.kpiDrafts} value={kpis.drafts} icon={<FileText />} hint={P.kpiDraftsHint.replace("{x}", din.format(kpis.draftAmount))} />
            <KpiCard label={P.kpiAwaiting} value={kpis.awaiting} icon={<Truck />} />
            <KpiCard label={P.kpiReceived.replace("{month}", monthLocative(month))} value={din.format(kpis.receivedAmount)} suffix="din" icon={<PackageCheck />} />
          </div>

          <section data-spotlight className="tb-cd fx-spot-border px-4 py-3">
          <FilterBar
            activeCount={status ? 1 : 0}
            search={
              <div className="field-input">
                <Search className="size-4" aria-hidden="true" />
                <label htmlFor={searchId} className="sr-only">{P.search}</label>
                <input
                  id={searchId}
                  type="search"
                  value={query}
                  placeholder={P.search}
                  maxLength={80}
                  onChange={(event) => { setQuery(event.target.value); syncUrl({ q: event.target.value }); }}
                />
              </div>
            }
            filters={chips.map(([value, label]) => (
              <button key={label} type="button" className="tp-fc focus-ring" aria-pressed={status === value} onClick={() => pickStatus(value)}>
                {label}
                {counts[value ?? "all"] > 0 ? <span className="tp-fc-n">{counts[value ?? "all"]}</span> : null}
              </button>
            ))}
          />
          </section>

          {empty ? (
            <section data-spotlight className="tb-cd fx-spot-border">
              <EmptyState icon={<Truck />} title={P.emptyTitle} description={P.emptyText} />
            </section>
          ) : <div className="po-split">
            <section data-spotlight className="tb-cd fx-spot-border">
              <div className="overflow-x-auto">
                <table className="app-table table-cards po-table" aria-label={P.title}>
                  <thead>
                    <tr>
                      <th scope="col">{P.colOrder}</th>
                      <th scope="col" className="num">{P.colItems}</th>
                      <th scope="col" className="num">{P.colAmount}</th>
                      <th scope="col">{P.colStatus}</th>
                      <th scope="col"><span className="sr-only">Akcije</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.length === 0 ? (
                      <tr><td colSpan={5} className="text-text-3">{loadError ? "Narudžbenice nisu učitane." : P.noResults}</td></tr>
                    ) : visible.map((row) => (
                      <tr key={row.id} data-selected={selected?.id === row.id || undefined}>
                        <td>
                          <span className="card-field-label">{P.colOrder}</span>
                          <Link
                            href={`/purchase-orders/${row.id}`}
                            className="font-semibold text-text no-underline hover:underline"
                            aria-current={selected?.id === row.id ? "true" : undefined}
                            onClick={(event) => {
                              if (window.matchMedia(DESKTOP).matches) { event.preventDefault(); setSelectedId(row.id); }
                            }}
                          >
                            #{row.number} · {row.supplierName ?? P.noSupplier}
                          </Link>
                          <small className="block text-ui-xs text-text-3">{subLine(row)}</small>
                        </td>
                        <td className="num"><span className="card-field-label">{P.colItems}</span>{row.itemCount}</td>
                        <td className="num"><span className="card-field-label">{P.colAmount}</span>{din.format(row.amount)} din</td>
                        <td><span className="card-field-label">{P.colStatus}</span><StatusChip tone={STATUS_CHIP[row.status].tone}>{STATUS_CHIP[row.status].label}</StatusChip></td>
                        <td>
                          <div className="flex flex-wrap justify-end gap-2">
                            {row.status === "nacrt" ? (
                              <PrimaryButton size="sm" variant="outline" leftIcon={<Send aria-hidden="true" />} disabled={pending} onClick={() => send(row)}>{P.send}</PrimaryButton>
                            ) : row.status === "poslato" ? (
                              <Link href={`/purchase-orders/${row.id}`} className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-border-strong px-3 text-ui-sm font-semibold text-text no-underline hover:bg-surface-2">
                                <PackageCheck className="size-4" aria-hidden="true" />{P.receive}
                              </Link>
                            ) : (
                              <a href={`/api/purchase-orders/${row.id}/pdf`} className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-border-strong px-3 text-ui-sm font-semibold text-text no-underline hover:bg-surface-2" aria-label={`${P.pdf} #${row.number}`}>
                                <FileText className="size-4" aria-hidden="true" />{P.pdf}
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {selected ? (
              <section data-spotlight className="tb-cd fx-spot-border po-detail" aria-label={`#${selected.number} · ${selected.supplierName ?? P.noSupplier}`}>
                <div className="tb-cd-h">
                  <h2 className="tb-tl">#{selected.number} · {selected.supplierName ?? P.noSupplier}</h2>
                  <StatusChip tone={STATUS_CHIP[selected.status].tone}>{STATUS_CHIP[selected.status].label}</StatusChip>
                </div>
                <div className="tb-cd-b pb-1">
                  <dl className="tb-kv tp-kv4">
                    <div><dt>{P.colItems}</dt><dd>{selected.itemCount}</dd></div>
                    <div><dt>{P.colAmount}</dt><dd>{din.format(selected.amount)} din</dd></div>
                  </dl>
                </div>
                {selected.lines?.length ? (
                  <div className="overflow-x-auto">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th scope="col">{P.colIngredient}</th>
                          <th scope="col" className="text-right">{P.colQty}</th>
                          <th scope="col" className="text-right">{P.colPrice}</th>
                          <th scope="col" className="text-right">{P.colAmount}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.lines.map((line, index) => (
                          <tr key={`${line.name}-${index}`}>
                            <td className="font-semibold text-text">{line.name}</td>
                            <td className="text-right tabular-nums">{qtyFmt.format(line.qty)} {line.unit}</td>
                            <td className="text-right tabular-nums text-text-2">{din.format(line.price)} din/{line.unit}</td>
                            <td className="text-right tabular-nums">{din.format(line.amount)} din</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <div className="tb-cd-f po-detail-f">
                  {selected.status === "nacrt" ? <span>{P.detailFooter}</span> : null}
                  <div className="flex flex-wrap gap-2">
                    <a href={`/api/purchase-orders/${selected.id}/pdf`} className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-border-strong px-3 text-ui-sm font-semibold text-text no-underline hover:bg-surface-2">
                      <FileText className="size-4" aria-hidden="true" />{P.pdf}
                    </a>
                    {selected.status === "nacrt" ? (
                      <PrimaryButton size="sm" variant="outline" leftIcon={<Copy aria-hidden="true" />} disabled={pending} onClick={() => send(selected)}>{P.copyAndSend}</PrimaryButton>
                    ) : (
                      <Link href={`/purchase-orders/${selected.id}`} className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-border-strong px-3 text-ui-sm font-semibold text-text no-underline hover:bg-surface-2">
                        {selected.status === "poslato" ? <><PackageCheck className="size-4" aria-hidden="true" />{P.receive}</> : P.detailOpen}
                      </Link>
                    )}
                  </div>
                </div>
              </section>
            ) : null}
          </div>}
      </>
    </PoPage>
  );
}
