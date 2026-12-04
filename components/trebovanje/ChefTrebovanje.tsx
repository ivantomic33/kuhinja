"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ClipboardList, Inbox, Package, Plus, Printer, Search, Truck, Users, X } from "lucide-react";
import { BentoCard } from "@/components/ui/BentoCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { StatusChip } from "@/components/ui/Chip";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { usePlan } from "@/lib/hooks/usePlan";
import { parseDecimal } from "@/lib/domain/parse";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { hasMinPlan, isUnlimited, minPlanFor } from "@/lib/plan/entitlements";
import { createPurchaseOrderDraft } from "@/lib/purchase-orders/actions";
import { formatQty } from "@/lib/stock/math";
import { rejectStockRequest } from "@/lib/trebovanje/actions";
import { groupShoppingRows, rowEstimate } from "@/lib/trebovanje/list";
import type { CookIngredientOption, ShoppingRow } from "@/lib/trebovanje/types";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { formatMoney } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { RequestForm } from "./RequestForm";
import { TrebovanjePage } from "./TrebovanjeHero";
import "@/components/ui/workspace.css";
import "./trebovanje.css";

type Chip = "all" | "urgent" | "cooks";

function namesLine(names: string[]): string {
  return names.length > 2 ? `${names.slice(0, 2).join(", ")}…` : names.join(", ");
}

export function ChefTrebovanje({
  workspaceId,
  hasVenue,
  rows,
  suppliers,
  ingredientOptions,
  stockItemCount,
  loadError,
}: {
  workspaceId: string;
  hasVenue: boolean;
  rows: ShoppingRow[];
  suppliers: Array<{ id: string; name: string }>;
  ingredientOptions: CookIngredientOption[];
  stockItemCount: number;
  loadError: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { plan, entitlements } = usePlan();
  const canOrder = entitlements.purchaseOrders;
  const [chip, setChip] = useState<Chip>("all");
  const [query, setQuery] = useState("");
  const [qtyText, setQtyText] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(() => new Set(rows.map((r) => r.ingredientId)));
  const [addOpen, setAddOpen] = useState(false);
  const [removeRow, setRemoveRow] = useState<ShoppingRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const [creating, setCreating] = useState(false);

  const supplierNames = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers]);
  const qtyOf = (row: ShoppingRow) => {
    const raw = qtyText[row.ingredientId];
    if (raw === undefined) return row.qty;
    const parsed = parseDecimal(raw);
    return parsed != null && parsed > 0 ? parsed : 0;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) =>
      (chip === "all" || (chip === "urgent" ? row.urgent : row.fromCook)) &&
      (!q || row.name.toLowerCase().includes(q)),
    );
  }, [rows, chip, query]);
  const groups = useMemo(() => groupShoppingRows(filtered, supplierNames), [filtered, supplierNames]);
  const allGroups = useMemo(() => groupShoppingRows(rows, supplierNames), [rows, supplierNames]);

  const total = rows.reduce((sum, row) => sum + rowEstimate(row, qtyOf(row)), 0);
  const urgentRows = rows.filter((r) => r.urgent);
  const urgentCount = urgentRows.length;
  const cookRows = rows.filter((r) => r.fromCook);
  const cookNames = [...new Set(cookRows.flatMap((r) => r.requesterNames))];
  const selectedRows = rows.filter((r) => selected.has(r.ingredientId) && qtyOf(r) > 0);
  const selectedGroupCount = allGroups.filter((g) => g.rows.some((r) => selected.has(r.ingredientId) && qtyOf(r) > 0)).length;

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function makeOrders() {
    if (selectedRows.length === 0) return;
    setCreating(true);
    const result = await createPurchaseOrderDraft({
      workspaceId,
      sourceAlerts: false,
      sourceTrebovanje: true,
      ingredientIds: selectedRows.map((r) => r.ingredientId),
      quantities: selectedRows.map((r) => ({ ingredientId: r.ingredientId, qty: Math.round(qtyOf(r) * 1000) / 1000 })),
      requestIds: selectedRows.flatMap((r) => r.requestIds),
    }).catch(() => null);
    setCreating(false);
    if (!result || "error" in result) {
      toast(result && "error" in result ? result.error.message : t.ordersError, "danger");
      return;
    }
    toast(t.ordersMade.replace("{k}", String(result.data.count)));
    router.push("/purchase-orders?status=nacrt");
  }

  async function confirmRemove() {
    if (!removeRow) return;
    setRemoving(true);
    let failed = false;
    for (const requestId of removeRow.requestIds) {
      const res = await rejectStockRequest({ requestId }).catch(() => null);
      if (!res || "error" in res) failed = true;
    }
    setRemoving(false);
    setRemoveRow(null);
    toast(failed ? t.sendError : t.removed, failed ? "danger" : undefined);
    router.refresh();
  }

  const printButton = (label: string, primary: boolean) => (
    <PrimaryButton
      variant={primary ? "primary" : "outline"}
      className={primary ? cn("fx-shine", fx.cta) : undefined}
      leftIcon={<Printer aria-hidden="true" />}
      onClick={() => window.print()}
      disabled={rows.length === 0}
    >
      {label}
    </PrimaryButton>
  );

  const showStockMeter = !hasMinPlan(plan, "pro") && !isUnlimited(entitlements.maxStockItems);

  return (
    <TrebovanjePage
      pill={urgentCount > 0 ? `${t.kpiUrgent}: ${urgentCount}` : null}
      lead={rows.length > 0
        ? t.leadChef.replace("{n}", String(rows.length)).replace("{m}", String(allGroups.length))
        : t.leadEmpty}
      actions={
        <>
          {canOrder ? (
            <PrimaryButton
              className={cn("fx-shine", fx.cta)}
              leftIcon={<ClipboardList aria-hidden="true" />}
              onClick={makeOrders}
              loading={creating}
              disabled={selectedGroupCount === 0}
            >
              {t.makeOrders.replace("{k}", String(selectedGroupCount))}
            </PrimaryButton>
          ) : printButton(t.printList, true)}
          <PrimaryButton variant="outline" leftIcon={<Plus aria-hidden="true" />} onClick={() => setAddOpen(true)} disabled={!hasVenue}>
            {t.addItem}
          </PrimaryButton>
          {canOrder ? printButton(t.print, false) : null}
        </>
      }
    >

      {rows.length > 0 ? <UsageStrip
        label={t.upsellTitle}
        title={t.upsellTitle}
        text={t.upsellBody}
        isPremium={canOrder}
        unlockPlan={minPlanFor("purchaseOrders") ?? "pro"}
        used={stockItemCount}
        max={isUnlimited(entitlements.maxStockItems) ? undefined : entitlements.maxStockItems}
        showMeter={showStockMeter}
      /> : null}

      {loadError ? <p role="alert" className="text-ui-sm text-danger">{t.loadError}</p> : null}

      {/* Ivan 01.12.: same layout without data — KPIs, filters and the list card stay; the empty state sits in the card. */}
      <>
          <div className={cn("stock-kpis", fx.kpis)}>
            <KpiCard label={t.kpiItems} icon={<Inbox />} value={rows.length} hint={t.kpiItemsFoot.replace("{m}", String(allGroups.length))} />
            <KpiCard label={t.kpiEstimate} icon={<Package />} value={`≈ ${formatMoney(total)}`} suffix="din" hint={t.kpiEstimateFoot} />
            <KpiCard
              label={t.kpiUrgent}
              icon={<AlertTriangle />}
              value={urgentCount}
              tone={urgentCount > 0 ? "bad" : undefined}
              hint={urgentRows.length ? urgentRows.slice(0, 2).map((row) => (row.sources.includes("nestalo") ? t.urgentOut.replace("{name}", row.name) : row.name)).join(" · ") : undefined}
            />
            <KpiCard label={t.kpiFromCooks} icon={<Users />} value={cookRows.length} hint={cookNames.length ? namesLine(cookNames) : undefined} />
          </div>

          <BentoCard
            data-spotlight
            className={cn("ws-panel fx-spot-border", fx.panel)}
            headerClassName="ws-panel-head print:hidden"
            header={(
              <FilterBar
                className="ws-fbar"
                activeCount={chip === "all" ? 0 : 1}
                search={
                  <label className="field-input">
                    <Search className="size-4" aria-hidden="true" />
                    <span className="sr-only">{t.search}</span>
                    <input type="search" value={query} placeholder={t.search} onChange={(e) => setQuery(e.target.value)} />
                  </label>
                }
                filters={(["all", "urgent", "cooks"] as const).map((value) => {
                  const count = value === "all" ? rows.length : value === "urgent" ? urgentCount : cookRows.length;
                  return (
                    <button
                      key={value}
                      type="button"
                      className="tp-fc focus-ring"
                      data-tone={value === "urgent" ? "bad" : undefined}
                      aria-pressed={chip === value}
                      onClick={() => setChip(value)}
                    >
                      {value === "all" ? t.chipAll : value === "urgent" ? t.chipUrgent : t.chipFromCooks}
                      {count > 0 ? <span className="tp-fc-n">{count}</span> : null}
                    </button>
                  );
                })}
              />
            )}
            flush={rows.length > 0}
            footer={rows.length > 0 ? (
              <>
                <span>{t.footerHint}</span>
                <strong className="text-text">{t.footerTotal.replace("{x}", formatMoney(total))}</strong>
              </>
            ) : undefined}
          >
            {rows.length === 0 ? (
              <EmptyState
                icon={<ClipboardList />}
                title={t.emptyTitle}
                description={t.emptyBody}
                actionLabel={t.addItem}
                onAction={hasVenue ? () => setAddOpen(true) : undefined}
              />
            ) : groups.length === 0 ? (
              <p className="px-[18px] py-6 text-ui-sm text-text-3">{t.filterEmpty}</p>
            ) : (
              <table className="app-table table-cards treb-table">
                <thead>
                  <tr>
                    {canOrder ? <th scope="col" className="w-10 print:hidden"><span className="sr-only">✓</span></th> : null}
                    <th scope="col">{t.colIngredient}</th>
                    <th scope="col" className="num">{t.colOnHand}</th>
                    <th scope="col" className="num">{t.colMin}</th>
                    <th scope="col" className="num">{t.colQty}</th>
                    <th scope="col" className="num">{t.colEstimate}</th>
                    <th scope="col">{t.colRequestedBy}</th>
                    <th scope="col" className="w-12 print:hidden"><span className="sr-only">✕</span></th>
                  </tr>
                </thead>
                {groups.map((group) => {
                  const groupName = group.supplierName ?? t.noSupplier;
                  const groupTotal = group.rows.reduce((sum, row) => sum + rowEstimate(row, qtyOf(row)), 0);
                  const allOn = group.rows.every((r) => selected.has(r.ingredientId));
                  return (
                    <tbody key={group.supplierId ?? "none"}>
                      <tr className="treb-grp" data-card-group>
                        <th scope="colgroup" colSpan={canOrder ? 8 : 7}>
                          <div className="treb-grp-in">
                            <label className="treb-grp-name">
                              {canOrder ? (
                                <input
                                  type="checkbox"
                                  className="size-[18px] print:hidden"
                                  aria-label={t.selectGroup.replace("{name}", groupName)}
                                  checked={allOn}
                                  onChange={(e) => group.rows.forEach((r) => toggle(r.ingredientId, e.target.checked))}
                                />
                              ) : null}
                              <span className="tr-grp-tile" aria-hidden="true"><Truck /></span>
                              <span>{groupName}</span>
                            </label>
                            <span className="treb-grp-meta">
                              {t.groupMeta.replace("{n}", String(group.rows.length)).replace("{x}", formatMoney(groupTotal))}
                            </span>
                          </div>
                        </th>
                      </tr>
                      {group.rows.map((row) => {
                        const qty = qtyOf(row);
                        return (
                          <tr key={row.ingredientId}>
                            {canOrder ? (
                              <td className="print:hidden">
                                <input
                                  type="checkbox"
                                  className="size-5"
                                  aria-label={t.selectRow.replace("{name}", row.name)}
                                  checked={selected.has(row.ingredientId)}
                                  onChange={(e) => toggle(row.ingredientId, e.target.checked)}
                                />
                              </td>
                            ) : null}
                            <td>
                              <div className="ws-name">
                                <span className="ws-tile" aria-hidden="true">{row.name.trim().charAt(0).toUpperCase() || "?"}</span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-text">{row.name}</p>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {row.sources.includes("nestalo") ? <StatusChip tone="bad">{t.srcOut}</StatusChip> : null}
                                    {row.sources.includes("nisko") ? <StatusChip tone="warn">{t.srcLow}</StatusChip> : null}
                                    {row.sources.includes("zahtev") ? <StatusChip tone="info">{t.srcRequest}</StatusChip> : null}
                                  </div>
                                  {row.reasons.length ? <p className="mt-1 text-ui-sm text-text-3">{row.reasons.join(" · ")}</p> : null}
                                </div>
                              </div>
                            </td>
                            <td className={cn("num", row.sources.includes("nestalo") ? "text-danger" : row.sources.includes("nisko") ? "text-warning" : undefined)}>
                              <span className="card-field-label">{t.colOnHand}</span>
                              {row.onHand == null ? "—" : `${formatQty(row.onHand)} ${row.unit}`}
                            </td>
                            <td className="num">
                              <span className="card-field-label">{t.colMin}</span>
                              {row.min ? `${formatQty(row.min)} ${row.unit}` : "—"}
                            </td>
                            <td className="num">
                              <label className="card-field-label" htmlFor={`qty-${row.ingredientId}`}>{t.colQty}</label>
                              <span className="inline-flex items-center gap-1 max-[719px]:w-full">
                                <input
                                  id={`qty-${row.ingredientId}`}
                                  className="field-control treb-qty text-right tabular-nums"
                                  inputMode="decimal"
                                  aria-label={t.qtyLabel.replace("{name}", row.name)}
                                  aria-invalid={qty <= 0 || undefined}
                                  value={qtyText[row.ingredientId] ?? formatQty(row.qty)}
                                  onChange={(e) => setQtyText((prev) => ({ ...prev, [row.ingredientId]: e.target.value }))}
                                />
                                <span className="whitespace-nowrap text-ui-sm text-text-3">{row.unit}</span>
                              </span>
                            </td>
                            <td className="num">
                              <span className="card-field-label">{t.colEstimate}</span>
                              {t.approx.replace("{x}", formatMoney(rowEstimate(row, qty)))}
                            </td>
                            <td>
                              <span className="card-field-label">{t.colRequestedBy}</span>
                              {[row.automatic ? t.automatic : null, ...row.requesterNames].filter(Boolean).join(", ")}
                            </td>
                            <td className="print:hidden">
                              {row.requestIds.length > 0 ? (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  aria-label={t.removeRequest.replace("{name}", row.name)}
                                  onClick={() => setRemoveRow(row)}
                                >
                                  <X className="size-[18px]" aria-hidden="true" />
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
            )}
          </BentoCard>
      </>

      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title={t.addItem}>
        <RequestForm
          options={ingredientOptions}
          submitLabel={t.save}
          onCancel={() => setAddOpen(false)}
          onSent={() => {
            setAddOpen(false);
            toast(t.added);
            router.refresh();
          }}
        />
      </BottomSheet>

      <ConfirmSheet
        open={removeRow !== null}
        onClose={() => setRemoveRow(null)}
        onConfirm={confirmRemove}
        title={t.removeConfirmTitle}
        description={t.removeConfirmBody}
        confirmLabel={t.removeConfirm}
        loading={removing}
        danger
      />
    </TrebovanjePage>
  );
}
