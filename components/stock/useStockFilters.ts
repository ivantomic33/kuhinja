"use client";

import { useEffect, useMemo, useState } from "react";
import type { PlanId } from "@/lib/plan/entitlements";
import { classifyStockAlert } from "@/lib/stock/alerts";
import { isAtLocation, toStorageLocation, type StockRow, type StorageLocation } from "@/lib/stock/types";

const stockPageSize = 25;
const alertRank = { crit: 0, warn: 1, bez: 2, ok: 3 };

export type StockStatusFilter = "nisko" | "nestalo";
export type StockItem = { row: StockRow } & ReturnType<typeof classifyStockAlert>;

function toStatusFilter(value: string | null): StockStatusFilter | null {
  return value === "nisko" || value === "nestalo" ? value : null;
}

/** Nestalo = 0 on hand; Nisko = above 0 but under the set minimum. */
export function stockFilterStatus(row: StockRow): StockStatusFilter | "ok" {
  if (row.hasLevel && row.qty <= 0) return "nestalo";
  if (row.hasLevel && row.min > 0 && row.qty < row.min) return "nisko";
  return "ok";
}

/** Search, ?mesto=&status= filters and pagination for the stock table. */
export function useStockFilters(rows: StockRow[], plan: PlanId) {
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const [locationFilter, setLocationFilter] = useState<StorageLocation | null>(null);
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter | null>(null);

  useEffect(() => {
    // ?mesto=&status= deep links (§6.1); read once on mount, no router dependency.
    const params = new URLSearchParams(window.location.search);
    setLocationFilter(toStorageLocation(params.get("mesto")));
    setStatusFilter(toStatusFilter(params.get("status")));
  }, []);

  function setQuery(next: string) {
    setQueryState(next);
    setPage(0);
  }

  function setUrlFilters(next: { mesto?: StorageLocation | null; status?: StockStatusFilter | null }) {
    const mesto = next.mesto !== undefined ? next.mesto : locationFilter;
    const status = next.status !== undefined ? next.status : statusFilter;
    setLocationFilter(mesto);
    setStatusFilter(status);
    setPage(0);
    const url = new URL(window.location.href);
    if (mesto) url.searchParams.set("mesto", mesto);
    else url.searchParams.delete("mesto");
    if (status) url.searchParams.set("status", status);
    else url.searchParams.delete("status");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }

  function clearFilters() {
    setUrlFilters({ mesto: null, status: null });
    setQueryState("");
  }

  const stock = useMemo<StockItem[]>(() => {
    return rows
      .filter((row) => row.hasLevel)
      .map((row) => ({ row, ...classifyStockAlert(row, plan) }))
      .sort((a, b) =>
        alertRank[a.status] - alertRank[b.status] ||
        a.row.name.localeCompare(b.row.name, "sr")
      );
  }, [rows, plan]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stock.filter(
      ({ row }) =>
        (!locationFilter || isAtLocation(row, locationFilter)) &&
        (!statusFilter || stockFilterStatus(row) === statusFilter) &&
        (row.name.toLowerCase().includes(q) || row.unit.toLowerCase().includes(q))
    );
  }, [stock, query, locationFilter, statusFilter]);

  const pageCount = filtered.length > 50 ? Math.ceil(filtered.length / stockPageSize) : 1;
  const currentPage = Math.min(page, pageCount - 1);
  const start = pageCount === 1 ? 0 : currentPage * stockPageSize;

  return {
    query,
    setQuery,
    locationFilter,
    statusFilter,
    setUrlFilters,
    clearFilters,
    activeFilterCount: (locationFilter ? 1 : 0) + (statusFilter ? 1 : 0),
    stock,
    filtered,
    outRows: stock.filter(({ row }) => stockFilterStatus(row) === "nestalo"),
    lowCount: stock.filter(({ row }) => stockFilterStatus(row) === "nisko").length,
    page: currentPage,
    setPage,
    pageCount,
    start,
    visibleStock: pageCount === 1 ? filtered : filtered.slice(start, start + stockPageSize),
  };
}
