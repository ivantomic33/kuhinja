"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Boxes,
  MoreHorizontal,
  Minus,
  Package,
  Plus,
  Scale,
  ScanSearch,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { BentoCard } from "@/components/ui/BentoCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { AnimatePresence } from "framer-motion";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import RouteError from "@/components/ui/RouteError";
import { FormSkeleton, StateLink } from "@/components/ui/RouteStates";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { FilterBar } from "@/components/ui/FilterBar";
import { LockChip } from "@/components/plan/LockChip";
import { StockTable } from "@/components/stock/StockTable";
import { useStockFilters } from "@/components/stock/useStockFilters";
import { StockPage } from "@/components/stock/StockHero";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { usePlan } from "@/lib/hooks/usePlan";
import { stockSr as t } from "@/lib/i18n/stock";
import * as sr from "@/lib/i18n/sr";
import {
  canAddStockItem,
  hasMinPlan,
  isUnlimited,
  minPlanFor,
  planDisplayName,
} from "@/lib/plan/entitlements";
import { removeStockLevel } from "@/lib/stock/actions";
import { stockValue } from "@/lib/stock/math";
import {
  STORAGE_LOCATIONS,
  isAtLocation,
  type RecipeForSale,
  type StockRow,
  type StorageLocation,
} from "@/lib/stock/types";
import { updateStockLocation } from "@/lib/stock/location-actions";
import { subscribeWorkspaceChannel } from "@/lib/realtime/workspace-channel";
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
  const searchId = useId();
  const {
    query, setQuery, locationFilter, statusFilter, setUrlFilters, clearFilters, activeFilterCount,
    stock, filtered, outRows, lowCount, page: currentPage, setPage, pageCount, start, visibleStock,
  } = useStockFilters(rows, plan);
  const [locationRow, setLocationRow] = useState<StockRow | null>(null);
  const locationReturnRef = useRef<HTMLElement | null>(null);

  const [modal, setModal] = useState<ModalKind>(null);
  const [saleMounted, setSaleMounted] = useState(false);
  useEffect(() => {
    // Tabla "Unesi prodaju" opens the sale sheet here (?prodaja=1); the header has no sale button (P §9.9).
    if (new URLSearchParams(window.location.search).get("prodaja") === "1") {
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

    // Loaded after hydration so supabase-js stays out of the page's first-load JS;
    // the 15 s poll below still runs if the chunk cannot load (offline).
    let unsubscribe: (() => void) | undefined;
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (active) unsubscribe = subscribeWorkspaceChannel(createClient(), activeVenueId, refreshStock);
    }).catch(() => {});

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
      unsubscribe?.();
    };
  }, [venueId]);

  const canWarn = hasMinPlan(plan, "pro");

  async function saveLocation(row: StockRow, location: StorageLocation | null) {
    if (!venueId || !row.hasLevel) return;
    const previous = row.location ?? null;
    setRows((current) => current.map((item) => item.id === row.id ? { ...item, location, places: item.qty ? [{ location, qty: item.qty }] : [] } : item));
    setLocationRow(null);
    const result = await updateStockLocation({ venueId, levelId: row.id, location }).catch(() => null);
    if (!result || "error" in result) {
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, location: previous, places: row.places } : item));
      toast(t.locationError, "danger");
      return;
    }
    toast(t.locationSaved);
  }
  const outCount = outRows.length;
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
          hint={outCount > 0 ? outRows.map(({ row }) => row.name).slice(0, 3).join(", ") : t.kpiAllInStock}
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
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
            />
          </div>
        }
        filters={
          <>
            <span className="sr-only">{t.locationLabel}</span>
            {([null, ...STORAGE_LOCATIONS] as const).map((loc) => {
              const count = loc ? stock.filter(({ row }) => isAtLocation(row, loc)).length : stockItemCount;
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
              onAction={clearFilters}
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
              title={query.trim() ? sr.listStates.noResults : sr.listStates.stock.empty}
              actionLabel={query.trim() ? sr.listStates.clearFilter : t.restockPrimary}
              onAction={() => {
                if (query.trim()) {
                  setQuery("");
                } else {
                  openRestock();
                }
              }}
            />
          ) : (
            <StockTable
              items={visibleStock}
              canWarn={canWarn}
              canWriteOff={entitlements.stockWriteOff}
              menuReturnRef={locationReturnRef}
              onRestock={openRestock}
              onMinSaved={(row, min) => {
                setRows((current) => current.map((item) => item.id === row.id ? { ...item, min } : item));
                refreshLiveStock.current();
                document.querySelector<HTMLElement>("th.col-min")?.focus();
              }}
              onWriteOff={openWriteOff}
              onSetLocation={setLocationRow}
              onHistory={openHistory}
              onRemove={(row) => { setRemoveError(undefined); setRemoveTarget(row); }}
            />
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
            {(locationRow.places?.length ?? 0) > 1 ? (
              <p className="text-ui-sm text-text-2">
                {t.moveAllHint.replace("{places}", (locationRow.places ?? []).map((place) => `${place.location ? t.locations[place.location] : t.locationNone} ${place.qty} ${locationRow.unit}`).join(" · "))}
              </p>
            ) : null}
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
