"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ClipboardList, Inbox, Package, Plus, Printer, SearchX, Send, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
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
import { FilterChips, type TrebovanjeFilter } from "./FilterChips";
import { RequestForm } from "./RequestForm";
import { RequisitionItemRow } from "./RequisitionItemRow";
import { RequisitionSearch } from "./RequisitionSearch";
import { SubmitBar } from "./SubmitBar";
import { SupplierGroup } from "./SupplierGroup";
import { TrebovanjePage } from "./TrebovanjeHero";
import "@/components/ui/workspace.css";
import "./trebovanje.css";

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
  const [chip, setChip] = useState<TrebovanjeFilter>("all");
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

  const sumOf = (list: ShoppingRow[]) => list.reduce((sum, row) => sum + rowEstimate(row, qtyOf(row)), 0);
  const total = sumOf(rows);
  const urgentRows = rows.filter((r) => r.urgent);
  const urgentCount = urgentRows.length;
  const cookRows = rows.filter((r) => r.fromCook);
  const cookNames = [...new Set(cookRows.flatMap((r) => r.requesterNames))];
  const selectedRows = rows.filter((r) => selected.has(r.ingredientId) && qtyOf(r) > 0);
  const checkedNoQty = rows.filter((r) => selected.has(r.ingredientId) && qtyOf(r) <= 0).length;

  function toggleMany(ids: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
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

  const showStockMeter = !hasMinPlan(plan, "pro") && !isUnlimited(entitlements.maxStockItems);
  // The bar carries the one primary action; without Pro it prints the whole list instead.
  const barRows = canOrder ? selectedRows : rows;

  return (
    <TrebovanjePage
      pill={urgentCount > 0 ? `${t.kpiUrgent}: ${urgentCount}` : null}
      lead={rows.length > 0
        ? t.leadChef.replace("{n}", String(rows.length)).replace("{m}", String(allGroups.length))
        : t.leadEmpty}
      actions={
        <>
          <PrimaryButton variant="outline" leftIcon={<Plus aria-hidden="true" />} onClick={() => setAddOpen(true)} disabled={!hasVenue}>
            {t.addItem}
          </PrimaryButton>
          {canOrder ? (
            <PrimaryButton variant="outline" leftIcon={<Printer aria-hidden="true" />} onClick={() => window.print()} disabled={rows.length === 0}>
              {t.print}
            </PrimaryButton>
          ) : null}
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

      {/* Ivan 01.12.: same layout without data — KPIs, filters and the list stay; the empty state sits in the list. */}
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

      <div className="treb-toolbar print:hidden">
        <RequisitionSearch value={query} onChange={setQuery} />
        <FilterChips value={chip} onChange={setChip} counts={{ all: rows.length, urgent: urgentCount, cooks: cookRows.length }} />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title={t.emptyTitle}
          description={t.emptyBody}
          actionLabel={t.addItem}
          onAction={hasVenue ? () => setAddOpen(true) : undefined}
        />
      ) : groups.length === 0 ? (
        query.trim() ? (
          <EmptyState
            icon={<SearchX />}
            title={t.searchEmptyTitle.replace("{q}", query.trim())}
            description={t.searchEmptyBody}
            actionLabel={t.searchClear}
            onAction={() => setQuery("")}
          />
        ) : (
          <EmptyState icon={<Inbox />} title={t.filterEmpty} actionLabel={t.chipAll} onAction={() => setChip("all")} />
        )
      ) : (
        <div className="treb-list">
          {groups.map((group) => {
            const ids = group.rows.map((r) => r.ingredientId);
            const key = group.supplierId ?? "none";
            return (
              <SupplierGroup
                key={key}
                id={`treb-g-${key}`}
                name={group.supplierName ?? t.noSupplier}
                count={group.rows.length}
                subtotal={sumOf(group.rows)}
                selectable={canOrder}
                selectedCount={ids.filter((id) => selected.has(id)).length}
                onToggleAll={(on) => toggleMany(ids, on)}
              >
                {group.rows.map((row) => (
                  <RequisitionItemRow
                    key={row.ingredientId}
                    row={row}
                    qty={qtyOf(row)}
                    qtyText={qtyText[row.ingredientId] ?? formatQty(row.qty)}
                    selectable={canOrder}
                    selected={selected.has(row.ingredientId)}
                    onToggle={(on) => toggleMany([row.ingredientId], on)}
                    onQtyText={(next) => setQtyText((prev) => ({ ...prev, [row.ingredientId]: next }))}
                    onRemove={row.requestIds.length > 0 ? () => setRemoveRow(row) : undefined}
                  />
                ))}
              </SupplierGroup>
            );
          })}
        </div>
      )}

      {rows.length > 0 ? (
        <SubmitBar
          label={canOrder ? t.selected : t.listTotal}
          count={barRows.length}
          total={sumOf(barRows)}
          hint={!canOrder ? undefined : checkedNoQty > 0 ? t.noQtyHint.replace("{n}", String(checkedNoQty)) : t.submitHint}
          actionLabel={canOrder ? t.submit : t.printList}
          actionIcon={canOrder ? <Send aria-hidden="true" /> : <Printer aria-hidden="true" />}
          onAction={canOrder ? makeOrders : () => window.print()}
          disabled={barRows.length === 0}
          loading={creating}
        />
      ) : null}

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
