"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Boxes,
  History,
  MapPin,
  MoreHorizontal,
  Minus,
  Package,
  Plus,
  Scale,
  ScanSearch,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { Badge } from "@/components/ui/Badge";
import { BentoCard } from "@/components/ui/BentoCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { AnimatePresence } from "framer-motion";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ProgressBar } from "@/components/ui/ProgressBar";
import RouteError from "@/components/ui/RouteError";
import { FormSkeleton, StateLink } from "@/components/ui/RouteStates";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { FilterBar } from "@/components/ui/FilterBar";
import { LockChip } from "@/components/plan/LockChip";
import { StockMinimum } from "@/components/stock/StockMinimum";
import { StockPage } from "@/components/stock/StockHero";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { usePlan } from "@/lib/hooks/usePlan";
import { stockSr as t } from "@/lib/i18n/stock";
import { sr } from "@/lib/i18n/sr";
import {
  canAddStockItem,
  hasMinPlan,
  isUnlimited,
  minPlanFor,
  planDisplayName,
} from "@/lib/plan/entitlements";
import { classifyStockAlert, type StockAlertStatus } from "@/lib/stock/alerts";
import { removeStockLevel } from "@/lib/stock/actions";
import {
  effectiveUsedToday,
  formatQty,
  stockLevelPercent,
  stockValue,
} from "@/lib/stock/math";
import {
  STORAGE_LOCATIONS,
  toStorageLocation,
  type RecipeForSale,
  type StockRow,
  type StorageLocation,
} from "@/lib/stock/types";
import { updateStockLocation } from "@/lib/stock/location-actions";
import { subscribeWorkspaceChannel } from "@/lib/realtime/workspace-channel";
import { createClient } from "@/lib/supabase/client";
import { fetchStockRows, keepStockSnapshot } from "@/lib/stock/read";
import { formatMoney } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import "./stock-alerts.css";

const HistorySheet = dynamic(() => import("./HistorySheet").then((module) => module.HistorySheet));
const InventoryModal = dynamic(() => import("./InventoryModal").then((module) => module.InventoryModal));
const VarianceSheet = dynamic(() => import("./VarianceSheet").then((module) => module.VarianceSheet));
const RestockModal = dynamic(() => import("./RestockModal").then((module) => module.RestockModal));
const SaleModal = dynamic(() => import("./SaleModal").then((module) => module.SaleModal));
const WriteOffModal = dynamic(() => import("./WriteOffModal").then((module) => module.WriteOffModal));
const stockPageSize = 25;

type ModalKind =
  | null
  | "sale"
  | "restock"
  | "writeoff"
  | "inventory"
  | "variance"
  | "history";

export type StockLoadMeta = {
  recipesTruncated: boolean;
  ingredientsTruncated: boolean;
  recipesCap: number;
  ingredientsCap: number;
  recipesLoaded: number;
  ingredientsLoaded: number;
};

export type StockWorkspaceProps = {
  venueId: string | null;
  initialRows: StockRow[];
  recipes: Promise<RecipeForSale[] | null>;
  loadError?: boolean;
  userId?: string | null;
  saleReport?: "summary" | "details" | null;
  /** Caps from the server load path; used for truncation warnings. */
  loadMeta?: StockLoadMeta;
};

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

const alertRank = { crit: 0, warn: 1, bez: 2, ok: 3 };

const shiftFormat = new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 1 });

/** "još 0,4 smene" / "još 2,5 smene" (P §9.9, M shot 10). */
function shiftEta(shifts: number) {
  const shown = shiftFormat.format(Math.max(0.1, shifts));
  return `još ${shown} ${shown === "1" ? "smena" : "smene"}`;
}

export function StockWorkspace({
  venueId,
  initialRows,
  recipes,
  loadError = false,
  userId = null,
  saleReport = null,
  loadMeta,
}: StockWorkspaceProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { entitlements, plan } = usePlan();
  const { showFreeLimit } = usePlanUi();
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState("");
  const searchId = useId();
  const [page, setPage] = useState(0);
  const [onlyRunout, setOnlyRunout] = useState(false);
  const [locationFilter, setLocationFilter] = useState<StorageLocation | null>(null);
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter | null>(null);
  const [locationRow, setLocationRow] = useState<StockRow | null>(null);
  const locationReturnRef = useRef<HTMLElement | null>(null);

  const [modal, setModal] = useState<ModalKind>(null);
  const [saleMounted, setSaleMounted] = useState(false);
  useEffect(() => {
    // ?mesto=&status= deep links (§6.1); read once on mount, no router dependency.
    const params = new URLSearchParams(window.location.search);
    setLocationFilter(toStorageLocation(params.get("mesto")));
    setStatusFilter(toStatusFilter(params.get("status")));
    // Tabla "Unesi prodaju" opens the sale sheet here (?prodaja=1); the header has no sale button (P §9.9).
    if (params.get("prodaja") === "1") {
      setSaleMounted(true);
      setModal("sale");
    }
  }, []);
  const refreshLiveStock = useRef<() => void>(() => {});
  const saleTrigger = useRef<HTMLButtonElement>(null);
  const stockVersion = useRef(0);
  const [removeTarget, setRemoveTarget] = useState<StockRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string>();
  const [historyIngredientId, setHistoryIngredientId] = useState<string | null>(
    null
  );
  const [restockPrefer, setRestockPrefer] = useState<string | null>(null);

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  useEffect(() => {
    if (!venueId) return;
    const activeVenueId = venueId;

    const supabase = createClient();
    let timeout: number | undefined;
    let active = true;
    let inFlight = false;
    let pending = false;

    async function settleStock() {
      timeout = undefined;
      inFlight = true;
      const version = stockVersion.current;
      try {
        const nextRows = await fetchStockRows(activeVenueId);
        if (active && stockVersion.current === version) {
          setRows((current) => keepStockSnapshot(current, nextRows));
        }
      } catch {
        // Keep the last successful snapshot until the next refresh.
      } finally {
        inFlight = false;
        if (pending) {
          pending = false;
          refreshStock();
        }
      }
    }

    function refreshStock() {
      if (!active || timeout !== undefined || document.hidden || !navigator.onLine) return;
      if (inFlight) {
        pending = true;
        return;
      }
      timeout = window.setTimeout(() => void settleStock(), 150);
    }

    const unsubscribe = subscribeWorkspaceChannel(supabase, venueId, refreshStock);

    // Recover missed events and deletes without a realtime delete feed across locations.
    const interval = window.setInterval(refreshStock, 15000);
    refreshLiveStock.current = refreshStock;
    document.addEventListener("visibilitychange", refreshStock);
    window.addEventListener("online", refreshStock);

    return () => {
      active = false;
      refreshLiveStock.current = () => {};
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshStock);
      window.removeEventListener("online", refreshStock);
      unsubscribe();
    };
  }, [venueId]);

  const canWarn = hasMinPlan(plan, "pro");

  function setUrlFilters(next: { mesto?: StorageLocation | null; status?: StockStatusFilter | null }) {
    const mesto = next.mesto !== undefined ? next.mesto : locationFilter;
    const status = next.status !== undefined ? next.status : statusFilter;
    setLocationFilter(mesto);
    setStatusFilter(status);
    setPage(0);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (mesto) url.searchParams.set("mesto", mesto);
    else url.searchParams.delete("mesto");
    if (status) url.searchParams.set("status", status);
    else url.searchParams.delete("status");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }

  async function saveLocation(row: StockRow, location: StorageLocation | null) {
    if (!venueId || !row.hasLevel) return;
    const previous = row.location ?? null;
    setRows((current) => current.map((item) => item.id === row.id ? { ...item, location } : item));
    setLocationRow(null);
    const result = await updateStockLocation({ venueId, levelId: row.id, location }).catch(() => null);
    if (!result || "error" in result) {
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, location: previous } : item));
      toast(t.locationError, "danger");
      return;
    }
    toast(t.locationSaved);
  }
  const filterRunout = canWarn && onlyRunout;
  const stock = useMemo(() => {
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
      ({ row, soon }) =>
        (!filterRunout || soon) &&
        (!locationFilter || row.location === locationFilter) &&
        (!statusFilter || stockFilterStatus(row) === statusFilter) &&
        (row.name.toLowerCase().includes(q) || row.unit.toLowerCase().includes(q))
    );
  }, [stock, query, filterRunout, locationFilter, statusFilter]);
  const outCount = stock.filter(({ row }) => stockFilterStatus(row) === "nestalo").length;
  const lowCount = stock.filter(({ row }) => stockFilterStatus(row) === "nisko").length;
  const activeFilterCount = (locationFilter ? 1 : 0) + (statusFilter ? 1 : 0);
  const pageCount = filtered.length > 50 ? Math.ceil(filtered.length / stockPageSize) : 1;
  const currentPage = Math.min(page, pageCount - 1);
  const start = pageCount === 1 ? 0 : currentPage * stockPageSize;
  const visibleStock = pageCount === 1 ? filtered : filtered.slice(start, start + stockPageSize);
  const belowMin = canWarn ? rows.filter((row) => row.hasLevel && row.qty > 0 && row.qty < row.min).length : 0;
  const stockItemCount = stock.length;
  const value = useMemo(() => stockValue(rows), [rows]);
  const maxStockItems = entitlements.maxStockItems;
  const stockUnlimited = isUnlimited(maxStockItems);
  const overStockLimit = !stockUnlimited && stockItemCount > maxStockItems;

  function refresh() {
    router.refresh();
  }

  function changeStockPage(next: number) {
    setPage(next);
    document.querySelector("#stock-levels .stock-table-scroll")?.scrollTo({ top: 0 });
    document.getElementById("stock-levels")?.scrollIntoView({ block: "start" });
  }


  function openStockLimit() {
    showFreeLimit("FREE_LIMIT_STOCK_ITEMS");
    toast(
      t.limitReached.replace(
        "{n}",
        String(stockUnlimited ? stockItemCount : maxStockItems)
      ),
      "danger"
    );
  }

  function openRestock(ingredientId?: string) {
    const target = ingredientId
      ? rows.find((row) => row.ingredientId === ingredientId)
      : null;
    const createsNew = target ? !target.hasLevel : false;
    if (createsNew && !canAddStockItem(plan, stockItemCount)) {
      openStockLimit();
      return;
    }
    setRestockPrefer(ingredientId ?? null);
    setModal("restock");
  }

  function openWriteOff() {
    if (!entitlements.stockWriteOff) {
      toast(t.upsellWriteOff, "danger");
      router.push("/premium");
      return;
    }
    setModal("writeoff");
  }

  function openInventory() {
    if (!entitlements.stockInventory) {
      toast(t.upsellInventory, "danger");
      router.push("/premium");
      return;
    }
    setModal("inventory");
  }

  function openVariance() {
    if (!entitlements.stockInventory) {
      toast(t.upsellInventory, "danger");
      router.push("/premium");
      return;
    }
    setModal("variance");
  }

  function openHistory(ingredientId?: string) {
    setHistoryIngredientId(ingredientId ?? null);
    setModal("history");
  }

  async function confirmRemove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setRemoveError(undefined);
    try {
      await removeStockLevel({ venueId: removeTarget.venueId, levelId: removeTarget.id });
      // A refresh started before the delete can still contain the removed level.
      stockVersion.current += 1;
      setRows((current) => current.map((row) => row.id === removeTarget.id
        ? { ...row, id: `virtual-${row.ingredientId}`, hasLevel: false, qty: 0, min: 0, usedToday: 0 }
        : row));
      refreshLiveStock.current();
      setRemoveTarget(null);
      document.getElementById("stock-levels")?.focus({ preventScroll: true });
      toast(t.removeSuccess, "success");
    } catch {
      setRemoveError(t.removeError);
    } finally {
      setRemoving(false);
    }
  }


  const historyName =
    rows.find((r) => r.ingredientId === historyIngredientId)?.name ?? null;

  const stockCountHint = stockUnlimited
    ? t.kpiUnlimited
    : `od ${maxStockItems} na ${planDisplayName(plan)} planu`;

  if (!venueId || loadError) {
    return (
      <StockPage lead={t.subtitle}>
        {loadError ? <RouteError message={sr.listStates.stock.error} /> : (
          <EmptyState icon={<Package />} title={sr.listStates.stock.noVenue}
            action={<StateLink href="/settings">{sr.listStates.openSettings}</StateLink>} />
        )}
      </StockPage>
    );
  }

  return (
    <StockPage
        lead={stockItemCount === 0
          ? t.emptyLead
          : `${t.leadItems.replace("{n}", String(stockItemCount))} · ${t.leadValue.replace("{value}", formatMoney(value))}`}
        actions={stockItemCount > 0 ? (
          <>
            <PrimaryButton
              className={cn("fx-shine", fx.cta)}
              leftIcon={<Plus aria-hidden="true" />}
              onClick={() => openRestock()}
            >
              {t.restockPrimary}
            </PrimaryButton>
            <DropdownMenu>
              <DropdownMenuTrigger>
                <PrimaryButton variant="outline" leftIcon={<MoreHorizontal aria-hidden="true" />}>
                  {t.more}
                </PrimaryButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={openWriteOff}>
                  <Minus aria-hidden="true" />{t.writeOff}
                  {!entitlements.stockWriteOff && minPlanFor("stockWriteOff") ? <span className="ui-menu-trail"><LockChip plan={minPlanFor("stockWriteOff")!} /></span> : null}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={openInventory}>
                  <Scale aria-hidden="true" />{t.inventory}
                  {!entitlements.stockInventory && minPlanFor("stockInventory") ? <span className="ui-menu-trail"><LockChip plan={minPlanFor("stockInventory")!} /></span> : null}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={openVariance}>
                  <ScanSearch aria-hidden="true" />{t.variance}
                  {!entitlements.stockInventory && minPlanFor("stockInventory") ? <span className="ui-menu-trail"><LockChip plan={minPlanFor("stockInventory")!} /></span> : null}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : undefined}
    >

      <UsageStrip
        label={t.kpiItems}
        used={stockItemCount}
        max={stockUnlimited ? Math.max(stockItemCount, 1) : maxStockItems}
        isPremium={stockUnlimited}
        planLabel={planDisplayName(plan)}
        className="stock-usage !mb-0 !gap-x-4"
      />

      {overStockLimit ? (
        <p className="rounded-[10px] border border-warning/40 bg-[var(--warning-soft)] px-4 py-3 text-sm text-text-2">
          {t.overLimitBanner}
        </p>
      ) : null}

      {loadMeta?.recipesTruncated || loadMeta?.ingredientsTruncated ? (
        <p
          role="status"
          className="rounded-[10px] border border-warning/40 bg-[var(--warning-soft)] px-4 py-3 text-sm text-text-2"
        >
          {[
            loadMeta.recipesTruncated
              ? t.loadTruncatedRecipes
                  .replace("{loaded}", String(loadMeta.recipesLoaded))
                  .replace("{cap}", String(loadMeta.recipesCap))
              : null,
            loadMeta.ingredientsTruncated
              ? t.loadTruncatedIngredients
                  .replace("{loaded}", String(loadMeta.ingredientsLoaded))
                  .replace("{cap}", String(loadMeta.ingredientsCap))
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}

      <div id="stockKpis" className={cn("stock-kpis", fx.kpis)}>
        <KpiCard
          label={t.kpiItems}
          value={stockItemCount}
          hint={stockCountHint}
          icon={<Boxes className="size-5" />}
        />
        <KpiCard
          label={t.kpiLowShort}
          value={lowCount}
          tone={lowCount > 0 ? "warn" : undefined}
          hint={belowMin > 0 || lowCount > 0 ? t.kpiBelowMin : t.kpiAllInStock}
          icon={<AlertTriangle className="size-5" />}
        />
        <KpiCard
          label={t.kpiOut}
          value={outCount}
          tone={outCount > 0 ? "bad" : undefined}
          hint={outCount > 0 ? stock.filter(({ row }) => stockFilterStatus(row) === "nestalo").map(({ row }) => row.name).slice(0, 3).join(", ") : t.kpiAllInStock}
          icon={<X className="size-5" />}
        />
        <KpiCard
          label={t.kpiValue}
          value={formatMoney(value)}
          suffix={t.din}
          hint={t.kpiValueFoot}
          icon={<Wallet className="size-5" />}
        />
      </div>

      <FilterBar
        activeCount={activeFilterCount}
        search={
          <div className="field-input">
            <Search className="size-4" aria-hidden="true" />
            <label className="sr-only" htmlFor={searchId}>{t.searchPlaceholder}</label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder={t.searchPlaceholder}
            />
          </div>
        }
        filters={
          <>
            <span className="sr-only">{t.locationLabel}</span>
            {([null, ...STORAGE_LOCATIONS] as const).map((loc) => {
              const count = loc ? stock.filter(({ row }) => row.location === loc).length : stockItemCount;
              return (
                <button
                  key={loc ?? "all"}
                  type="button"
                  className="tp-fc focus-ring"
                  aria-pressed={locationFilter === loc}
                  onClick={() => setUrlFilters({ mesto: loc })}
                >
                  {loc ? t.locations[loc] : t.locationAll}
                  {count > 0 ? <span className="tp-fc-n">{count}</span> : null}
                </button>
              );
            })}
            <span className="tp-vsep" aria-hidden="true" />
            <span className="sr-only">{t.statusFilterLabel}</span>
            {([null, "nisko", "nestalo"] as const).map((st) => (
              <button
                key={st ?? "all-status"}
                type="button"
                className="tp-fc focus-ring"
                data-tone={st === "nisko" ? "warn" : st === "nestalo" ? "bad" : undefined}
                aria-pressed={statusFilter === st}
                onClick={() => setUrlFilters({ status: st })}
              >
                {st === "nisko" ? t.statusFilterLow : st === "nestalo" ? t.statusFilterOut : t.statusFilterAll}
                {st === "nisko" && lowCount > 0 ? <span className="tp-fc-n">{lowCount}</span> : null}
                {st === "nestalo" && outCount > 0 ? <span className="tp-fc-n">{outCount}</span> : null}
              </button>
            ))}
          </>
        }
      />

        <BentoCard
          id="stock-levels"
          data-spotlight
          className={cn("ws-panel scroll-mt-24 fx-spot-border", fx.panel)}
          tabIndex={-1}
          flush={filtered.length > 0}
          footer={
            <>
              <span>{t.tableFooter}</span>
              {pageCount > 1 ? (
                <div className="flex items-center gap-2">
                  <span className="tabular-nums">{`${start + 1}–${start + visibleStock.length} / ${filtered.length}`}</span>
                  <PrimaryButton size="sm" variant="outline" disabled={currentPage === 0} onClick={() => changeStockPage(currentPage - 1)}>Prethodna</PrimaryButton>
                  <PrimaryButton size="sm" variant="outline" disabled={currentPage + 1 === pageCount} onClick={() => changeStockPage(currentPage + 1)}>Sledeća</PrimaryButton>
                </div>
              ) : null}
            </>
          }
        >
          {rows.length === 0 ? (
            <EmptyState icon={<Package />} title={sr.listStates.stock.noIngredients}
              action={<StateLink href="/ingredients">{sr.listStates.openIngredients}</StateLink>} />
          ) : filtered.length === 0 && activeFilterCount > 0 ? (
            <EmptyState
              icon={<Package className="size-6" />}
              title={t.filterEmptyTitle}
              description={t.filterEmptyBody}
              actionLabel={t.filterClear}
              onAction={() => {
                setUrlFilters({ mesto: null, status: null });
                setOnlyRunout(false);
                setQuery("");
              }}
            />
          ) : stockItemCount === 0 && !query.trim() ? (
            <EmptyState
              icon={<Boxes className="size-6" />}
              title={t.emptyTitle}
              description={t.emptyBody}
              action={<PrimaryButton leftIcon={<Plus aria-hidden="true" />} onClick={() => openRestock()}>{t.emptyAdd}</PrimaryButton>}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Package className="size-6" />}
              title={filterRunout ? sr.listStates.stock.filteredEmpty : query.trim() ? sr.listStates.noResults : sr.listStates.stock.empty}
              actionLabel={filterRunout || query.trim() ? sr.listStates.clearFilter : t.restockPrimary}
              onAction={() => {
                if (filterRunout || query.trim()) {
                  setOnlyRunout(false);
                  setQuery("");
                } else {
                  openRestock();
                }
              }}
            />
          ) : (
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
                  {visibleStock.map(({ row, status, remainingShifts }) => {
                    const out = row.hasLevel && row.qty <= 0;
                    const low = row.hasLevel && !out && row.min > 0 && row.qty < row.min;
                    return (
                      <tr key={row.ingredientId} className={stockRail(canWarn, status)}>
                        <td>
                          <p className="font-semibold text-text">{row.name}</p>
                          {stockSubline(row) ? <p className="text-ui-xs text-text-3">{stockSubline(row)}</p> : null}
                        </td>
                        <td data-label={t.colOnHand} className={cn("num stk-on", canWarn && out && "text-danger", canWarn && low && "text-warning")}>
                          {row.hasLevel ? (
                            <>
                              <span className="stock-qty">{formatQty(row.qty)}</span>
                              <span className="stock-qty-unit">{row.unit}</span>
                            </>
                          ) : (
                            <span className="text-text-3">—</span>
                          )}
                        </td>
                        <td className="num col-min" data-label={t.colMin}>
                          <StockMinimum
                            row={row}
                            onSetUp={() => openRestock(row.ingredientId)}
                            onSaved={(min) => {
                              setRows((current) => current.map((item) => item.id === row.id ? { ...item, min } : item));
                              refreshLiveStock.current();
                              document.querySelector<HTMLElement>("th.col-min")?.focus();
                            }}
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
                              onClick={() => openRestock(row.ingredientId)}
                            >
                              <span>{t.restock}</span>
                            </PrimaryButton>
                            <DropdownMenu>
                              <DropdownMenuTrigger>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  aria-label={`${t.rowMenu}: ${row.name}`}
                                  onClick={(event) => { locationReturnRef.current = event.currentTarget; }}
                                >
                                  <MoreHorizontal className="size-[18px]" aria-hidden="true" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent>
                                <DropdownMenuLabel>{row.name}</DropdownMenuLabel>
                                <DropdownMenuItem onSelect={() => openWriteOff()}>
                                  <Minus aria-hidden="true" />{t.writeOff}
                                  {!entitlements.stockWriteOff && minPlanFor("stockWriteOff") ? <span className="ui-menu-trail"><LockChip plan={minPlanFor("stockWriteOff")!} /></span> : null}
                                </DropdownMenuItem>
                                {row.hasLevel ? (
                                  <DropdownMenuItem onSelect={() => setLocationRow(row)}>
                                    <MapPin aria-hidden="true" />{t.setLocation}
                                  </DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem onSelect={() => openHistory(row.ingredientId)}>
                                  <History aria-hidden="true" />{t.history}
                                </DropdownMenuItem>
                                {row.hasLevel ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" onSelect={() => { setRemoveError(undefined); setRemoveTarget(row); }}>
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
          )}
        </BentoCard>


      <BottomSheet
        open={locationRow !== null}
        onClose={() => setLocationRow(null)}
        title={locationRow ? t.setLocationFor.replace("{name}", locationRow.name) : t.setLocation}
        returnFocusRef={locationReturnRef}
      >
        {locationRow ? (
          <fieldset className="grid gap-2">
            <legend className="sr-only">{t.locationLabel}</legend>
            {([...STORAGE_LOCATIONS, null] as const).map((loc) => (
              <label key={loc ?? "none"} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] border border-border px-3">
                <input
                  type="radio"
                  name="stock-location"
                  checked={(locationRow.location ?? null) === loc}
                  onChange={() => void saveLocation(locationRow, loc)}
                />
                <span>{loc ? t.locations[loc] : t.locationNone}</span>
              </label>
            ))}
          </fieldset>
        ) : null}
      </BottomSheet>
      <ConfirmSheet
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
        title={t.remove}
        description={removeTarget ? t.removeConfirm(removeTarget.name) : undefined}
        confirmLabel={t.remove}
        error={removeError}
        loading={removing}
        danger
      />
      {saleMounted ? (
        <Suspense fallback={modal === "sale" ? (
          <BottomSheet open onClose={() => setModal(null)} title={t.saleTitle} size="lg" returnFocusRef={saleTrigger}>
            <FormSkeleton fields={2} />
          </BottomSheet>
        ) : null}>
          <SaleModal
            open={modal === "sale"}
            onClose={() => setModal(null)}
            returnFocusRef={saleTrigger}
            venueId={venueId}
            recipes={recipes}
            stockRows={rows}
            userId={entitlements.stockMoveAudit ? userId : null}
            saleReport={saleReport}
            onOpenRestock={() => openRestock()}
            onSaved={() => refreshLiveStock.current()}
          />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <AnimatePresence>
          {modal === "restock" ? <RestockModal key="restock"
            open={modal === "restock"}
            onClose={() => setModal(null)}
            venueId={venueId}
            rows={rows}
            preferIngredientId={restockPrefer}
            userId={entitlements.stockMoveAudit ? userId : null}
            canSetPrice={entitlements.stockRestock}
            maxStockItems={stockUnlimited ? undefined : maxStockItems}
            stockItemCount={stockItemCount}
            onLimitReached={openStockLimit}
            onSaved={refresh}
          /> : null}
          {modal === "writeoff" ? <WriteOffModal key="writeoff"
            open={modal === "writeoff"}
            onClose={() => setModal(null)}
            venueId={venueId}
            rows={rows.filter((row) => row.hasLevel)}
            userId={entitlements.stockMoveAudit ? userId : null}
            onSaved={() => refreshLiveStock.current()}
          /> : null}
          {modal === "inventory" ? <InventoryModal key="inventory"
            open={modal === "inventory"}
            onClose={() => setModal(null)}
            venueId={venueId}
            rows={rows}
            userId={entitlements.stockMoveAudit ? userId : null}
            onSaved={() => {
              refreshLiveStock.current();
              // Popis je trenutak istine — odmah pokaži odstupanja.
              setModal("variance");
            }}
          /> : null}
          {modal === "variance" ? <VarianceSheet key="variance"
            open={modal === "variance"}
            onClose={() => setModal(null)}
            venueId={venueId}
            onOpenHistory={openHistory}
          /> : null}
          {modal === "history" ? <HistorySheet key="history"
            open={modal === "history"}
            onClose={() => setModal(null)}
            venueId={venueId}
            ingredientId={historyIngredientId}
            ingredientName={historyName}
          /> : null}
        </AnimatePresence>
      </Suspense>
    </StockPage>
  );
}

function stockRail(canWarn: boolean, status: StockAlertStatus) {
  return canWarn && (status === "crit" || status === "warn") ? `stock-${status}` : undefined;
}

type StockStatusFilter = "nisko" | "nestalo";

function toStatusFilter(value: string | null): StockStatusFilter | null {
  return value === "nisko" || value === "nestalo" ? value : null;
}

/** Nestalo = 0 on hand; Nisko = above 0 but under the set minimum. */
function stockFilterStatus(row: StockRow): StockStatusFilter | "ok" {
  if (row.hasLevel && row.qty <= 0) return "nestalo";
  if (row.hasLevel && row.min > 0 && row.qty < row.min) return "nisko";
  return "ok";
}

function stockSubline(row: StockRow): string | null {
  const parts = [row.location ? t.locations[row.location] : null, row.supplierName ?? null].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Mockup chips: Nestalo (0 on hand) / Nisko (under the minimum) / OK. */
function StatusBadge({ row, status, canWarn }: { row: StockRow; status: StockAlertStatus; canWarn: boolean }) {
  if (status === "bez") {
    return <Badge variant="neutral">{t.statusNone}</Badge>;
  }
  const filterStatus = stockFilterStatus(row);
  if (filterStatus === "nestalo") return <Badge variant="danger">{t.statusFilterOut}</Badge>;
  // Free: low-stock alerts are a Pro feature (stockAlerts), so no Nisko chip.
  if (filterStatus === "nisko" && canWarn) return <Badge variant="warning">{t.statusFilterLow}</Badge>;
  return <Badge variant="success">{t.statusOk}</Badge>;
}
