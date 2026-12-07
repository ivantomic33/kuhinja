"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { useMobileCardEntrance } from "./MotionPrimitives";

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  compare?: (left: T, right: T) => number;
  align?: "left" | "right" | "center";
  hideOnMobile?: boolean;
  className?: string;
  /** Set to null when the header should be announced only in the desktop table. */
  mobileLabel?: string | null;
  price?: boolean;
  /** ≤719 px card: "corner" pins the cell top right next to the name (e.g. icon actions). */
  mobileSlot?: "corner";
};

export type DataTableSort = { column: string; direction: "ascending" | "descending" };

export function sortTableRows<T>(rows: T[], columns: DataTableColumn<T>[], sort?: DataTableSort) {
  const compare = columns.find(column => column.id === sort?.column)?.compare;
  if (!sort || !compare) return rows;
  const multiplier = sort.direction === "ascending" ? 1 : -1;
  return [...rows].sort((left, right) => multiplier * compare(left, right));
}

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  rowLabel?: (row: T) => string;
  label?: string;
  empty?: ReactNode;
  className?: string;
  stickyFirst?: boolean;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: (ids: string[]) => void;
  /** Compact rows (mockup tables use the default 56 px rows). */
  dense?: boolean;
  stacked?: boolean;
  scrollRef?: RefObject<HTMLDivElement | null>;
  /** When controlled, the caller sorts the full list before paging it. */
  sort?: DataTableSort;
  onSortChange?: (sort: DataTableSort | undefined) => void;
  onRowClick?: (row: T) => void;
};

export function DataTable<T>({
  columns, rows, rowKey, rowLabel, label = "Tabela", empty, className, stickyFirst = true,
  selectable = false, selectedIds, onToggleSelect, onToggleSelectAll, dense = false,
  stacked = false, scrollRef, sort, onSortChange, onRowClick,
}: DataTableProps<T>) {
  const density = dense ? "compact" : "comfortable";
  const [internalSort, setInternalSort] = useState<DataTableSort>();
  const [internalSelection, setInternalSelection] = useState<Set<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);
  const tableId = useId();
  const checkboxes = useRef(new Map<string, HTMLInputElement>());
  const range = useRef<{ anchor: string; last: string; baseline: Set<string> } | null>(null);
  const activeSort = onSortChange ? sort : internalSort;
  const displayRows = useMemo(() => onSortChange ? rows : sortTableRows(rows, columns, activeSort), [
    rows, columns, activeSort, onSortChange,
  ]);
  const selection = selectedIds ?? internalSelection;
  const allIds = displayRows.map(rowKey);
  const cardRows = useMobileCardEntrance(stacked && allIds.length > 0);
  const selectedCount = allIds.filter(id => selection.has(id)).length;
  const allSelected = allIds.length > 0 && selectedCount === allIds.length;
  const someSelected = selectedCount > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  function changeSort(next?: DataTableSort) {
    range.current = null;
    if (onSortChange) onSortChange(next);
    else setInternalSort(next);
  }

  function updateSelection(next: Set<string>) {
    if (!selectedIds) setInternalSelection(next);
    for (const id of allIds) {
      if (next.has(id) !== selection.has(id)) onToggleSelect?.(id);
    }
  }

  function selectRow(id: string, checked: boolean) {
    range.current = null;
    const next = new Set(selection);
    if (checked) next.add(id);
    else next.delete(id);
    updateSelection(next);
  }

  function extendSelection(id: string, direction: number) {
    const index = allIds.indexOf(id);
    const target = allIds[index + direction];
    if (!target) return;
    const previous = range.current;
    const continuing = previous?.last === id && allIds.includes(previous.anchor);
    const anchor = continuing ? previous.anchor : id;
    const baseline = continuing ? previous.baseline : new Set(selection);
    const anchorIndex = allIds.indexOf(anchor);
    const targetIndex = index + direction;
    const next = new Set(baseline);
    for (const item of allIds.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1)) {
      next.add(item);
    }
    range.current = { anchor, last: target, baseline };
    updateSelection(next);
    checkboxes.current.get(target)?.focus();
  }

  if (rows.length === 0 && empty) return <>{empty}</>;

  const sortableColumns = columns.filter(column => column.compare);
  return (
    <div className={cn("data-table min-w-0 [--table-check-width:5.5rem]", className)} data-density={density}>
      {/* App mockup: no density toolbar; only the ≤767 px card view keeps a sort select. */}
      {stacked && sortableColumns.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3.5 py-2 md:hidden">
          <label htmlFor={`${tableId}-sort`} className="flex min-w-0 items-center gap-2 text-ui-sm">
            <span>Sortiranje</span>
            <select
              id={`${tableId}-sort`}
              className="field-control min-w-0 max-w-full"
              value={activeSort ? `${activeSort.column}:${activeSort.direction}` : ""}
              onChange={event => {
                const column = sortableColumns.find(col => event.currentTarget.value.startsWith(`${col.id}:`));
                changeSort(column ? {
                  column: column.id,
                  direction: event.currentTarget.value.endsWith(":descending") ? "descending" : "ascending",
                } : undefined);
              }}
            >
              <option value="">Podrazumevani redosled</option>
              {sortableColumns.flatMap(column => [
                <option key={`${column.id}:ascending`} value={`${column.id}:ascending`}>{column.header} ↑ rastuće</option>,
                <option key={`${column.id}:descending`} value={`${column.id}:descending`}>{column.header} ↓ opadajuće</option>,
              ])}
            </select>
          </label>
        </div>
      ) : null}
      <div ref={scrollRef} className={cn("data-table-scroll app-scroll", stacked && "data-table-stacked")} role="region" aria-label={label} tabIndex={0}>
        <table className={stacked ? "app-table table-cards" : "app-table"} role="table" aria-label={label}>
          <thead role="rowgroup">
            <tr role="row">
              {selectable ? (
                <th scope="col" role="columnheader" className="data-table-check">
                  <label htmlFor={`${tableId}-select-all`} className="flex items-center gap-2 text-ui-sm">
                    <input
                      id={`${tableId}-select-all`}
                      ref={selectAllRef}
                      type="checkbox"
                      aria-label={`Sve: ${label}`}
                      checked={allSelected}
                      onChange={() => {
                        range.current = null;
                        const next = new Set(selection);
                        for (const id of allIds) {
                          if (allSelected) next.delete(id);
                          else next.add(id);
                        }
                        if (onToggleSelectAll) {
                          if (!selectedIds) setInternalSelection(next);
                          onToggleSelectAll(allIds);
                        } else updateSelection(next);
                      }}
                      className="focus-ring size-4 shrink-0 accent-accent"
                    />
                    <span>Sve</span>
                  </label>
                </th>
              ) : null}
              {columns.map((column, index) => {
                const direction = activeSort?.column === column.id ? activeSort.direction : "none";
                const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowDownUp;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    role="columnheader"
                    aria-sort={column.compare ? direction : undefined}
                    className={cn(
                      "group/th",
                      column.align === "right" && "num",
                      column.align === "center" && "text-center",
                      column.hideOnMobile && "hidden md:table-cell",
                      stickyFirst && index === 0 && (selectable ? "data-table-first-after-check" : "data-table-first"),
                      column.className
                    )}
                  >
                    {column.compare ? (
                      <button
                        type="button"
                        className={cn(
                          // Same 11 px uppercase label as the other headers (preflight resets text-transform on buttons).
                          "focus-ring inline-flex min-h-8 items-center gap-1 rounded-sm text-[11px] font-semibold uppercase tracking-[0.06em] text-inherit hover:text-text",
                          column.align === "right" ? "flex-row-reverse text-end" : "text-start"
                        )}
                        onClick={() => changeSort({ column: column.id, direction: direction === "ascending" ? "descending" : "ascending" })}
                      >
                        {column.header}
                        <Icon className={cn("size-3 shrink-0", direction === "none" && "opacity-0 group-hover/th:opacity-100")} aria-hidden="true" />
                      </button>
                    ) : column.mobileLabel === null ? (
                      <span className="sr-only">{column.header}</span>
                    ) : column.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody role="rowgroup" ref={cardRows}>
            {displayRows.map(row => {
              const id = rowKey(row);
              const checked = selection.has(id);
              return (
                <tr
                  key={id}
                  role="row"
                  data-selected={checked || undefined}
                  className={cn("motion-safe:transition-colors motion-safe:duration-150", onRowClick && "cursor-pointer")}
                  onClick={onRowClick ? event => {
                    if (event.target instanceof Element && !event.target.closest("button, a, input, label, [role='dialog']")) onRowClick(row);
                  } : undefined}
                >
                  {selectable ? (
                    <td role="cell" className="data-table-check">
                      <label htmlFor={`${tableId}-row-${id}`} className="inline-flex min-h-9 items-center gap-2">
                        <input
                          id={`${tableId}-row-${id}`}
                          ref={element => {
                            if (element) checkboxes.current.set(id, element);
                            else checkboxes.current.delete(id);
                          }}
                          type="checkbox"
                          checked={checked}
                          aria-label={`${sr.common.select}: ${rowLabel?.(row) ?? id}`}
                          aria-keyshortcuts="Shift+ArrowUp Shift+ArrowDown"
                          onChange={event => selectRow(id, event.currentTarget.checked)}
                          onKeyDown={event => {
                            if (event.key === "Tab") range.current = null;
                            if (!event.shiftKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                            event.preventDefault();
                            extendSelection(id, event.key === "ArrowUp" ? -1 : 1);
                          }}
                          className="focus-ring size-4 shrink-0 accent-accent"
                        />
                        <span className="text-ui-sm text-text-2">{sr.common.select}</span>
                      </label>
                    </td>
                  ) : null}
                  {columns.map((column, index) => (
                    <td
                      key={column.id}
                      role="cell"
                      data-card-price={column.price || undefined}
                      data-card-slot={column.mobileSlot}
                      className={cn(
                        column.align === "right" && "num",
                        column.align === "center" && "text-center",
                        column.hideOnMobile && "hidden md:table-cell",
                        stickyFirst && index === 0 && (selectable ? "data-table-first-after-check" : "data-table-first"),
                        column.className
                      )}
                    >
                      {stacked && column.mobileLabel != null ? (
                        <span className="card-field-label">{column.mobileLabel}</span>
                      ) : null}
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
