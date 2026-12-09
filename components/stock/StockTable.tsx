"use client";

import type { RefObject } from "react";
import { History, MapPin, MoreHorizontal, Minus, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { LockChip } from "@/components/plan/LockChip";
import { StockMinimum } from "@/components/stock/StockMinimum";
import { stockFilterStatus, type StockItem } from "@/components/stock/useStockFilters";
import { stockSr as t } from "@/lib/i18n/stock";
import { minPlanFor } from "@/lib/plan/entitlements";
import type { StockAlertStatus } from "@/lib/stock/alerts";
import { effectiveUsedToday, formatQty, stockLevelPercent } from "@/lib/stock/math";
import type { StockRow } from "@/lib/stock/types";
import { cn } from "@/lib/utils/cn";

type StockTableProps = {
  items: StockItem[];
  canWarn: boolean;
  canWriteOff: boolean;
  /** Row menu trigger, so the location sheet can return focus to it. */
  menuReturnRef: RefObject<HTMLElement | null>;
  onRestock: (ingredientId: string) => void;
  onMinSaved: (row: StockRow, min: number) => void;
  onWriteOff: () => void;
  onSetLocation: (row: StockRow) => void;
  onHistory: (ingredientId: string) => void;
  onRemove: (row: StockRow) => void;
};

export function StockTable({
  items,
  canWarn,
  canWriteOff,
  menuReturnRef,
  onRestock,
  onMinSaved,
  onWriteOff,
  onSetLocation,
  onHistory,
  onRemove,
}: StockTableProps) {
  const writeOffPlan = canWriteOff ? null : minPlanFor("stockWriteOff");
  return (
    <div className="app-scroll stock-table-scroll overflow-auto" role="region" aria-label={t.title} tabIndex={0}>
      <table className="app-table stock-table">
        <thead>
          <tr>
            <th scope="col">{t.colIngredient}</th>
            <th scope="col" className="num">{t.colOnHand}</th>
            <th scope="col" className="num col-min" tabIndex={-1}>{t.colMin}</th>
            <th scope="col" className="stk-wide">{t.colLevel}</th>
            <th scope="col" className="stk-wide">{t.colEnough}</th>
            <th scope="col">{t.colStatus}</th>
            <th scope="col"><span className="sr-only">{t.actions}</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ row, status, remainingShifts }) => {
            const out = row.hasLevel && row.qty <= 0;
            const low = row.hasLevel && !out && row.min > 0 && row.qty < row.min;
            const subline = stockSubline(row);
            return (
              <tr key={row.ingredientId} className={stockRail(canWarn, status)}>
                <td>
                  <p className="font-semibold text-text">{row.name}</p>
                  {subline ? <p className="text-ui-xs text-text-3">{subline}</p> : null}
                </td>
                <td data-label={t.colOnHand} className={cn("num stk-on", canWarn && out && "text-danger", canWarn && low && "text-warning")}>
                  {row.hasLevel ? (
                    <>
                      <span className="stock-qty">{formatQty(row.qty)}</span>
                      <span className="stock-qty-unit">{row.unit}</span>
                      {(row.places && row.places.length > 1 ? row.places : [{ location: row.location ?? null, qty: undefined }]).map((place) => {
                        const label = place.location ? t.locations[place.location] : t.locationNone;
                        return (
                          <button
                            key={place.location ?? "none"}
                            type="button"
                            className={cn("stk-loc", !place.location && "is-empty")}
                            aria-label={`${t.setLocation}: ${row.name} (${label}${place.qty != null ? ` ${formatQty(place.qty)} ${row.unit}` : ""})`}
                            onClick={(event) => { menuReturnRef.current = event.currentTarget; onSetLocation(row); }}
                          >
                            <MapPin aria-hidden="true" />{label}
                            {place.qty != null ? <b className="stk-loc-qty">{formatQty(place.qty)}</b> : null}
                          </button>
                        );
                      })}
                    </>
                  ) : (
                    <span className="text-text-3">—</span>
                  )}
                </td>
                <td className="num col-min" data-label={t.colMin}>
                  <StockMinimum
                    row={row}
                    onSetUp={() => onRestock(row.ingredientId)}
                    onSaved={(min) => onMinSaved(row, min)}
                  />
                </td>
                <td className="stk-wide min-w-[120px]" data-label={t.colLevel}>
                  <StockLevel row={row} status={status} compact />
                </td>
                <td data-label={t.colEnoughShort} className={cn("stk-wide stk-enough text-ui-sm", canWarn && out ? "text-danger" : canWarn && remainingShifts < 1 && row.hasLevel ? "text-warning" : "text-text-2")}>
                  {!row.hasLevel ? "—" : out ? t.enoughOut : Number.isFinite(remainingShifts) ? shiftEta(remainingShifts) : "—"}
                </td>
                <td className="stk-status">
                  <StatusBadge row={row} status={status} canWarn={canWarn} />
                </td>
                <td className="stk-act">
                  <div className="flex items-center justify-end gap-1">
                    <PrimaryButton
                      size="sm"
                      variant="outline"
                      className="stock-restock "
                      leftIcon={<Plus aria-hidden="true" />}
                      aria-label={`${t.restock} ${row.name}`}
                      onClick={() => onRestock(row.ingredientId)}
                    >
                      <span>{t.restock}</span>
                    </PrimaryButton>
                    <DropdownMenu>
                      <DropdownMenuTrigger>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`${t.rowMenu}: ${row.name}`}
                          onClick={(event) => { menuReturnRef.current = event.currentTarget; }}
                        >
                          <MoreHorizontal className="size-[18px]" aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuLabel>{row.name}</DropdownMenuLabel>
                        <DropdownMenuItem onSelect={onWriteOff}>
                          <Minus aria-hidden="true" />{t.writeOff}
                          {writeOffPlan ? <span className="ui-menu-trail"><LockChip plan={writeOffPlan} /></span> : null}
                        </DropdownMenuItem>
                        {row.hasLevel ? (
                          <DropdownMenuItem onSelect={() => onSetLocation(row)}>
                            <MapPin aria-hidden="true" />{t.setLocation}
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem onSelect={() => onHistory(row.ingredientId)}>
                          <History aria-hidden="true" />{t.history}
                        </DropdownMenuItem>
                        {row.hasLevel ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => onRemove(row)}>
                              <Trash2 aria-hidden="true" />{t.remove}
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function stockBarTone(
  status: StockAlertStatus,
  hasMin: boolean
): "success" | "warning" | "danger" | "empty" | "accent" {
  if (status === "bez") return "empty";
  if (status === "crit") return "danger";
  if (status === "warn") return "warning";
  if (status === "ok" && hasMin) return "success";
  return "accent";
}

function StockLevel({
  row,
  status,
  compact = false,
}: {
  row: StockRow;
  status: StockAlertStatus;
  compact?: boolean;
}) {
  const hasMin = row.min > 0;
  const label = row.hasLevel
    ? `${row.name}: ${formatQty(row.qty)} ${row.unit}${hasMin ? "" : ` · ${t.levelWithoutMin}`}`
    : `${row.name}: ${t.statusNone}`;
  const tone = stockBarTone(status, hasMin);
  return (
    <div className={compact ? "max-w-[120px]" : undefined} title={label}>
      <ProgressBar
        value={
          row.hasLevel
            ? stockLevelPercent(row.qty, row.min, effectiveUsedToday(row))
            : 0
        }
        tone={tone}
        trackClassName={cn(
          "stock-bar",
          !hasMin && row.hasLevel && "stock-bar-presence"
        )}
        ariaLabel={label}
      />
    </div>
  );
}

const shiftFormat = new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 1 });

/** "još 0,4 smene" / "još 2,5 smene" (P §9.9, M shot 10). */
function shiftEta(shifts: number) {
  const shown = shiftFormat.format(Math.max(0.1, shifts));
  return `još ${shown} ${shown === "1" ? "smena" : "smene"}`;
}

function stockRail(canWarn: boolean, status: StockAlertStatus) {
  return canWarn && (status === "crit" || status === "warn") ? `stock-${status}` : undefined;
}

function stockSubline(row: StockRow): string | null {
  return row.supplierName ?? null;
}

/** Mockup chips: Nestalo (0 on hand) / Nisko (under the minimum) / OK. */
function StatusBadge({ row, status, canWarn }: { row: StockRow; status: StockAlertStatus; canWarn: boolean }) {
  if (status === "bez") {
    return <Badge appearance="outline" variant="secondary">{t.statusNone}</Badge>;
  }
  const filterStatus = stockFilterStatus(row);
  if (filterStatus === "nestalo") return <Badge appearance="outline" variant="destructive">{t.statusFilterOut}</Badge>;
  // Free: low-stock alerts are a Pro feature (stockAlerts), so no Nisko chip.
  if (filterStatus === "nisko" && canWarn) return <Badge appearance="outline" variant="warning">{t.statusFilterLow}</Badge>;
  return <Badge appearance="outline" variant="success">{t.statusOk}</Badge>;
}
