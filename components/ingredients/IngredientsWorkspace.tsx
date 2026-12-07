"use client";

import { startTransition, useId, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, BookOpen, Calculator, Carrot, FileSpreadsheet, Plus, Search, TrendingUp, Truck } from "lucide-react";
import "@/components/ui/workspace.css";
import "./ingredients.css";
import { CreateIngredientSheet } from "@/components/create/CreateIngredientSheet";
import { DeleteIngredientButton } from "@/components/create/DeleteIngredientButton";
import { ExportButtons } from "@/components/exports/ExportButtons";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { BentoCard } from "@/components/ui/BentoCard";
import { DataTable, sortTableRows, type DataTableColumn, type DataTableSort } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { monthLocative } from "@/lib/ingredients/meta";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import RouteError from "@/components/ui/RouteError";
import { FilterBar } from "@/components/ui/FilterBar";
import { LockChip } from "@/components/plan/LockChip";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { useWorkspacePagination, WorkspacePagination } from "@/components/ui/WorkspacePagination";
import { usePlan } from "@/lib/hooks/usePlan";
import * as sr from "@/lib/i18n/sr";
import { ingredientsPageSr as P } from "@/lib/i18n/catalog-pages";
import type { IngredientMeta, IngredientsPageMeta } from "@/lib/ingredients/meta";
import { minPlanFor } from "@/lib/plan/entitlements";
import type { CachedIngredient } from "@/lib/offline/cache";
import { FREE_MAX_INGREDIENTS } from "@/lib/plan/limits";
import { queryKeys } from "@/lib/query/keys";
import { useHydratedData } from "@/lib/query/use-hydrated-data";
import { formatMoney } from "@/lib/utils/format";
import { TableMoney } from "@/components/ui/TableMoney";



function formatDateSr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sr-Latn-RS", { timeZone: "Europe/Belgrade", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}.`;
}

export type IngredientsWorkspaceProps = {
  venueId?: string | null;
  workspaceId?: string | null;
  loadError?: boolean;
  meta?: IngredientsPageMeta;
};

export function IngredientsWorkspace({
  venueId = null,
  workspaceId = null,
  loadError = false,
  meta,
}: IngredientsWorkspaceProps) {
  const { isFree, isPremium, entitlements } = usePlan();
  const showChange = entitlements.priceHistory;
  const router = useRouter();
  const [chip, setChip] = useState<"all" | "up">("all");
  const metaOf = (id: string): IngredientMeta => meta?.byId[id] ?? { supplierName: null, recipeCount: 0, change30: null };
  const { showFreeLimit } = usePlanUi();
  const queryClient = useQueryClient();
  const listKey = queryKeys.ingredients(venueId);
  const items = useHydratedData<CachedIngredient[]>(listKey);
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CachedIngredient | null>(null);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const hasQuery = Boolean(query.trim());
  const [sort, setSort] = useState<DataTableSort>();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((row) => {
      const m = meta?.byId[row.id];
      if (chip === "up" && !((m?.change30 ?? 0) > 0)) return false;
      return (
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.unit.toLowerCase().includes(q) ||
        Boolean(m?.supplierName?.toLowerCase().includes(q))
      );
    });
  }, [items, query, chip, meta]);
  const upRows = items
    .map((row) => ({ row, change: meta?.byId[row.id]?.change30 ?? null }))
    .filter((x): x is { row: CachedIngredient; change: number } => x.change != null && x.change > 0)
    .sort((a, b) => b.change - a.change);
  const fmt1 = (v: number) => new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  const columns: DataTableColumn<CachedIngredient>[] = [
    {
      id: "name",
      header: P.colIngredient,
      compare: (a, b) => a.name.localeCompare(b.name, "sr-Latn"),
      cell: item => (
        <div className="ws-name">
          <span className="ws-tile" aria-hidden="true">{item.name.trim().charAt(0).toUpperCase() || "?"}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-text">{item.name}</p>
            <p className="ws-sub">
              <span className="ws-chip">{item.unit}</span>
              {metaOf(item.id).supplierName ? <span className="truncate">{metaOf(item.id).supplierName}</span> : null}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "price",
      header: P.colPrice,
      mobileLabel: P.colPriceMobile,
      compare: (a, b) => a.price - b.price,
      align: "right",
      price: true,
      className: "font-semibold",
      cell: item => <TableMoney value={item.price} unit={item.unit} />,
    },
    {
      id: "waste",
      header: P.colWaste,
      mobileLabel: P.colWaste,
      compare: (a, b) => a.waste_percent - b.waste_percent,
      align: "right",
      className: "whitespace-nowrap tabular-nums",
      cell: item => `${formatMoney(item.waste_percent, { fractionDigits: 0 })}%`,
    },
    ...(showChange ? [{
      id: "change",
      header: P.colChange,
      mobileLabel: P.colChangeMobile,
      align: "right" as const,
      compare: (a: CachedIngredient, b: CachedIngredient) => (metaOf(a.id).change30 ?? 0) - (metaOf(b.id).change30 ?? 0),
      className: "whitespace-nowrap tabular-nums",
      cell: (item: CachedIngredient) => {
        const change = metaOf(item.id).change30;
        if (change == null || change === 0) return <span className="text-text-3">{P.noChange}</span>;
        return change > 0
          ? <span className="ing-delta is-up"><ArrowUpRight aria-hidden="true" />+{fmt1(change)}%</span>
          : <span className="ing-delta is-down"><ArrowDownRight aria-hidden="true" />−{fmt1(Math.abs(change))}%</span>;
      },
    }] : []),
    {
      id: "recipes",
      header: P.colInRecipes,
      mobileLabel: P.colInRecipesMobile,
      align: "right",
      compare: (a, b) => metaOf(a.id).recipeCount - metaOf(b.id).recipeCount,
      className: "tabular-nums",
      cell: item => {
        const count = metaOf(item.id).recipeCount;
        return <span className={count > 0 ? "ing-count" : "ing-count is-zero"}><BookOpen aria-hidden="true" />{count}</span>;
      },
    },
    {
      id: "actions",
      header: "Akcije",
      mobileLabel: null,
      mobileSlot: "corner",
      cell: item => (
        <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end" onClick={(e) => e.stopPropagation()}>
          <DeleteIngredientButton compact ingredientId={item.id} ingredientName={item.name} onDeleted={handleDeleted} />
        </div>
      ),
    },
  ];
  const { page, pageCount, goToPage, scrollRef, visible } = useWorkspacePagination(sortTableRows(filtered, columns, sort));

  function openCreate() {
    if (isFree && items.length >= FREE_MAX_INGREDIENTS) {
      showFreeLimit("FREE_LIMIT_INGREDIENTS");
      return;
    }
    setEditTarget(null);
    setOpen(true);
  }

  function handleDeleted(id: string) {
    queryClient.setQueryData<CachedIngredient[]>(listKey, (prev) => prev?.filter((row) => row.id !== id));
  }

  return (
    <SpotlightGroup className={cn("ws-page", styles.page)}>
      <WorkspaceHero
        id="ingredients-title"
        title={P.title}
        pill={!loadError && items.length > 0 ? P.leadCount.replace("{n}", String(items.length)) : null}
        lead={(!loadError && items.length === 0
          ? [P.leadEmpty]
          : [
              meta ? P.leadSuppliers.replace("{m}", String(meta.supplierCount)) : null,
              meta?.pricesUpdatedAt ? P.leadUpdated.replace("{date}", formatDateSr(meta.pricesUpdatedAt)) : null,
            ]
        ).filter(Boolean).join(" · ") || P.leadEmpty}
        /* Empty state: its own card carries the one solid button (M README). */
        actions={!loadError && items.length > 0 ? (
          <>
            <PrimaryButton
              type="button"
              className={cn("fx-shine", styles.cta)}
              leftIcon={<Plus className="size-4" aria-hidden="true" />}
              onClick={openCreate}
            >
              {P.newIngredient}
            </PrimaryButton>
            {/* .hide-m: export and Excel import are desktop-only header actions (P §11). */}
            <span className="hide-m contents">
              <PrimaryButton
                type="button"
                variant="outline"
                leftIcon={<FileSpreadsheet className="size-4" aria-hidden="true" />}
                onClick={() => router.push("/uvoz?izvor=excel")}
              >
                {P.importExcel}
              </PrimaryButton>
              <ExportButtons scope="ingredients" workspaceId={workspaceId} formats={["csv", "xlsx"]} />
            </span>
          </>
        ) : undefined}
        icon={<Carrot />}
        orbit={[<Truck key="t" />, <TrendingUp key="u" />, <Calculator key="c" />]}
      />

      {!loadError && items.length > 0 ? (
        isFree ? (
          <UsageStrip
            label={P.meterLabel}
            title={P.upsellFreeTitle}
            text={P.upsellFreeText}
            used={items.length}
            max={FREE_MAX_INGREDIENTS}
            isPremium={isPremium}
            unlockPlan="pro"
          />
        ) : (
          <UsageStrip
            label={P.upsellStarterTitle}
            title={P.upsellStarterTitle}
            text={P.upsellStarterText}
            isPremium={entitlements.priceHistory}
            unlockPlan={minPlanFor("priceHistory") ?? "pro"}
            showMeter={false}
          />
        )
      ) : null}

      {!loadError ? (
        <div className={cn(meta ? (meta.costLeader ? "stock-kpis" : "stock-kpis stock-kpis-3") : undefined, styles.kpis)}>
          <KpiCard label={P.kpiCount} icon={<Carrot />} value={items.length} hint={isFree ? P.kpiCountFree : P.kpiCountUnlimited} />
          <KpiCard
            label={P.kpiUp}
            icon={<TrendingUp />}
            value={showChange ? upRows.length : P.kpiUpLocked}
            suffix={showChange ? P.kpiUpUnit : undefined}
            tone={showChange && upRows.length > 0 ? "warn" : showChange ? undefined : "muted"}
            hint={!showChange
              ? <LockChip plan={minPlanFor("priceHistory") ?? "pro"} />
              : upRows[0]
                ? P.kpiUpFoot.replace("{name}", upRows[0].row.name).replace("{x}", fmt1(upRows[0].change))
                : undefined}
          />
          <KpiCard
            label={P.kpiSuppliers}
            icon={<Truck />}
            value={meta?.supplierCount ?? 0}
            hint={meta?.topSupplier ? P.kpiSuppliersFoot.replace("{name}", meta.topSupplier.name).replace("{k}", String(meta.topSupplier.count)) : undefined}
          />
          {meta?.costLeader ? (
            <KpiCard
              label={P.kpiCostShare}
              icon={<Calculator />}
              value={meta.costLeader.name}
              hint={P.kpiCostShareFoot
                .replace("{p}", String(meta.costLeader.pct))
                .replace("{month}", monthLocative(meta.costLeader.month))}
            />
          ) : null}
        </div>
      ) : null}

      {loadError ? (
        <RouteError message={sr.listStates.ingredients.error} />
      ) : (
        <>
          <BentoCard
            data-spotlight
            className={cn("ws-panel fx-spot-border", styles.panel)}
            headerClassName="ws-panel-head"
            header={
              <FilterBar
                className="ws-fbar"
                activeCount={chip === "up" ? 1 : 0}
                search={
                  <div className="field-input">
                    <Search className="size-4" aria-hidden="true" />
                    <label htmlFor={searchId} className="sr-only">{P.search}</label>
                    <input
                      id={searchId}
                      ref={searchRef}
                      type="search"
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        startTransition(() => {
                          setQuery(value);
                          goToPage(0);
                        });
                      }}
                      placeholder={P.search}
                    />
                  </div>
                }
                filters={
                  <>
                    <button type="button" className="tp-fc focus-ring" aria-pressed={chip === "all"} onClick={() => { setChip("all"); goToPage(0); }}>
                      {P.chipAll}<span className="tp-fc-n">{items.length}</span>
                    </button>
                    {showChange ? (
                      <>
                        <span className="tp-vsep" aria-hidden="true" />
                        <button type="button" className="tp-fc focus-ring" data-tone="warn" aria-pressed={chip === "up"} onClick={() => { setChip("up"); goToPage(0); }}>
                          {P.chipUp}{upRows.length > 0 ? <span className="tp-fc-n">{upRows.length}</span> : null}
                        </button>
                      </>
                    ) : null}
                  </>
                }
              />
            }
            flush={filtered.length > 0}
            bodyClassName="min-w-0"
            footer={
              items.length > 0 ? (
                <>
                  <span>{P.footer}</span>
                  <WorkspacePagination page={page} pageCount={pageCount} goToPage={goToPage} />
                </>
              ) : null
            }
          >
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Carrot className="size-7" aria-hidden="true" />}
              title={hasQuery || chip !== "all" ? sr.listStates.noResults : P.emptyTitle}
              description={hasQuery || chip !== "all" ? undefined : P.emptyBody}
              actionLabel={hasQuery || chip !== "all" ? sr.listStates.clearSearch : P.newIngredient}
              onAction={hasQuery || chip !== "all" ? () => {
                setChip("all");
                setQuery("");
                goToPage(0);
                if (searchRef.current) {
                  searchRef.current.value = "";
                  searchRef.current.focus();
                }
              } : openCreate}
              action={hasQuery || chip !== "all" ? undefined : (
                <>
                  <PrimaryButton type="button" leftIcon={<Plus className="size-4" aria-hidden="true" />} onClick={openCreate}>{P.newIngredient}</PrimaryButton>
                  <PrimaryButton type="button" variant="secondary" onClick={() => router.push("/uvoz?izvor=excel")}>{P.importExcel}</PrimaryButton>
                </>
              )}
            />
          ) : (
            <DataTable
              columns={columns}
              rows={visible}
              rowKey={item => item.id}
              rowLabel={item => item.name}
              label={sr.ingredients.title}
              scrollRef={scrollRef}
              sort={sort}
              onSortChange={next => {
                setSort(next);
                goToPage(0);
              }}
              onRowClick={item => {
                setEditTarget(item);
                setOpen(true);
              }}
              stacked
            />
          )}
          </BentoCard>
        </>
      )}

      <CreateIngredientSheet
        key={editTarget?.id ?? "create"}
        open={open}
        onClose={() => {
          setOpen(false);
          setEditTarget(null);
        }}
        venueId={venueId}
        currentCount={items.length}
        existing={items}
        ingredient={editTarget}
        onCreated={(ingredient) => {
          queryClient.setQueryData<CachedIngredient[]>(listKey, (prev) =>
            [...(prev ?? []).filter((row) => row.id !== ingredient.id), ingredient].sort(
              (a, b) => a.name.localeCompare(b.name, "sr")
            )
          );
        }}
      />
    </SpotlightGroup>
  );
}
