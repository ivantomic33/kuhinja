"use client";

import { memo, startTransition, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, BookOpen, Calculator, Flame, MoreHorizontal, Plus, Scale, Search } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import {
  CreateRecipeSheet,
  type CreatedRecipeSummary,
} from "@/components/create/CreateRecipeSheet";
import { DeleteRecipeButton } from "@/components/recipes/DeleteRecipeButton";
import { RecipeFoodCostDialog } from "@/components/recipes/RecipeFoodCostDialog";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { StatusChip } from "@/components/ui/Chip";
import { FilterBar } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { BentoCard } from "@/components/ui/BentoCard";
import { DataTable, type DataTableColumn, type DataTableSort } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { FoodCostCell } from "@/components/ui/FoodCostCell";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import RouteError from "@/components/ui/RouteError";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { WorkspacePagination } from "@/components/ui/WorkspacePagination";
import type { RecipeFoodCost } from "@/lib/calc/recipe-food-cost";
import { allergenLabel, isAllergenCode } from "@/lib/allergens/catalog";
import { recipesPageSr as P } from "@/lib/i18n/catalog-pages";
import { minPlanFor } from "@/lib/plan/entitlements";
import { suggestedPrice, type RecipeStats } from "@/lib/recipes/stats";
import { formatDinPortion } from "@/lib/utils/format";
import { usePlan } from "@/lib/hooks/usePlan";
import * as sr from "@/lib/i18n/sr";
import { FREE_MAX_RECIPES } from "@/lib/plan/limits";
import { queryKeys } from "@/lib/query/keys";
import { listRecipesAction } from "@/lib/recipes/actions";
import "@/components/ui/workspace.css";
import { cn } from "@/lib/utils/cn";
import { WorkspaceHero, workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import {
  RECIPE_LIST_PAGE_SIZE,
  isRecipeListSortColumn,
  type RecipeListSort,
} from "@/lib/recipes/list-params";
import type { RecipeListPageResult } from "@/lib/recipes/list-server";
import { TableMoney } from "@/components/ui/TableMoney";
import {
  DEFAULT_VENUE_FOOD_COST_TARGET,
  isOverVenueTarget,
  isWithinVenueTarget,
  venueTargetLabel,
  type VenueFoodCostTarget,
} from "@/lib/venues/food-cost-target";

const RecipeFoodCostCell = memo(FoodCostCell);

function formatDateSr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("sr-Latn-RS", { timeZone: "Europe/Belgrade", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}.`;
}
const SEARCH_DEBOUNCE_MS = 300;

export type RecipeListItem = {
  id: string;
  name: string;
  venue_id: string;
  portions: number;
  selling_price: number;
  description: string | null;
  foodCost?: RecipeFoodCost;
  updatedLabel?: string | null;
  updated_at?: string | null;
  ingredientCount?: number;
  allergens?: string[];
};

export type RecipesWorkspaceProps = {
  canSeeInsights: boolean;
  venueId?: string | null;
  loadError?: boolean;
  /** SSR dehydrated query key so the first paint reuses server data. */
  initialListKey?: QueryKey;
  /** Venue trošak namirnica band (Settings → Ciljni trošak namirnica). */
  target?: VenueFoodCostTarget;
  /** KPIs over all recipes (recipe_cost_snapshot), §9.2. */
  stats?: RecipeStats;
};

function sortFromTable(sort?: DataTableSort): RecipeListSort {
  if (!sort) return { column: "updated_at", direction: "descending" };
  const column =
    sort.column === "price"
      ? "selling_price"
      : isRecipeListSortColumn(sort.column)
        ? sort.column
        : "updated_at";
  return { column, direction: sort.direction };
}

function emptyPage(sort: RecipeListSort): RecipeListPageResult {
  return {
    rows: [],
    totalCount: 0,
    page: 0,
    pageSize: RECIPE_LIST_PAGE_SIZE,
    pageCount: 1,
    query: "",
    sort,
  };
}

export function RecipesWorkspace({
  canSeeInsights,
  venueId = null,
  loadError = false,
  target = DEFAULT_VENUE_FOOD_COST_TARGET,
  stats,
}: RecipesWorkspaceProps) {
  const { isFree, isPremium, entitlements } = usePlan();
  const router = useRouter();
  const { showFreeLimit } = usePlanUi();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  // `?q=` comes from the Ctrl+K palette ("Traži recepte").
  const urlQuery = useSearchParams()?.get("q")?.trim() ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [page, setPage] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<DataTableSort>();
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [chip, setChip] = useState<"all" | "over">("all");
  const [allCount, setAllCount] = useState(0);
  const didShowAlert = useRef(false);

  const listSort = useMemo(() => sortFromTable(sort), [sort]);
  const baseListKey = queryKeys.recipesList(venueId, {
    query: debouncedQuery,
    page,
    pageSize: RECIPE_LIST_PAGE_SIZE,
    sort: listSort,
  });
  // Same key as the SSR payload for "Sve"; "Iznad cilja" is a server filter.
  const listKey: QueryKey = chip === "over" ? [...baseListKey, "over"] : baseListKey;

  useEffect(() => {
    if (urlQuery) setQueryInput(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      startTransition(() => {
        setDebouncedQuery(queryInput.trim());
        setPage(0);
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [queryInput]);

  const listQuery = useQuery({
    queryKey: listKey,
    enabled: Boolean(venueId) && !loadError,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<RecipeListPageResult> => {
      if (!venueId) return emptyPage(listSort);
      const result = await listRecipesAction({
        venueId,
        query: debouncedQuery,
        page,
        pageSize: RECIPE_LIST_PAGE_SIZE,
        sort: listSort,
        overTarget: chip === "over",
      });
      if ("error" in result) {
        throw new Error(result.error.message);
      }
      return result.data;
    },
  });

  const listPage = listQuery.data ?? emptyPage(listSort);
  const unfilteredTotal = chip === "all" && !debouncedQuery && listQuery.data ? listQuery.data.totalCount : null;
  const knownTotal = unfilteredTotal ?? allCount;
  useEffect(() => {
    if (unfilteredTotal != null) setAllCount(unfilteredTotal);
  }, [unfilteredTotal]);
  const recipes = listPage.rows as RecipeListItem[];
  const totalCount = listPage.totalCount;
  const pageCount = listPage.pageCount;
  const hasQuery = Boolean(debouncedQuery);
  const selectedRecipe = recipes.find((recipe) => recipe.id === selectedRecipeId);
  const showLoadError = loadError || listQuery.isError;

  useEffect(() => {
    if (didShowAlert.current) return;
    const overTarget = recipes.filter((recipe) => isOverVenueTarget(recipe.foodCost?.percent ?? 0, target));
    const first = overTarget[0];
    if (!first) return;

    didShowAlert.current = true;
    try {
      if (sessionStorage.getItem("treuplate.recipe-food-cost-alert")) return;
      sessionStorage.setItem("treuplate.recipe-food-cost-alert", "1");
    } catch {
      // Keep the alert usable if browser storage is blocked.
    }

    toast(canSeeInsights
      ? `${overTarget.length} ${overTarget.length === 1 ? "recept" : "recepata"} iznad cilja troška namirnica`
      : "1 recept iznad cilja troška namirnica · detalj na Pro", {
      tone: "danger",
      action: { label: "Pogledaj", onClick: () => setSelectedRecipeId(first.id) },
    });
  }, [canSeeInsights, recipes, target, toast]);

  function goToPage(next: number) {
    scrollRef.current?.scrollTo({ top: 0 });
    setPage(next);
  }

  function invalidateLists() {
    void queryClient.invalidateQueries({ queryKey: queryKeys.recipesListRoot(venueId) });
  }

  const columns: DataTableColumn<RecipeListItem>[] = [
    {
      id: "name",
      header: P.colRecipe,
      compare: (a, b) => a.name.localeCompare(b.name, "sr-Latn"),
      cell: recipe => (
        <div className="ws-name">
          <span className="ws-tile" aria-hidden="true">{recipe.name.trim().charAt(0).toUpperCase() || "?"}</span>
          <div className="min-w-0">
            <p className="font-semibold text-text md:line-clamp-1">{recipe.name}</p>
            <p className="ws-sub">
              <span className="ws-chip">{P.ingredientCount.replace("{n}", String(recipe.ingredientCount ?? 0))}</span>
            </p>
            {entitlements.allergens && recipe.allergens?.length ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {recipe.allergens.map((code) => (
                  <StatusChip key={code} tone="warn" className="text-[11px]">
                    {isAllergenCode(code) ? allergenLabel(code) : code}
                  </StatusChip>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      id: "portion",
      header: P.colPortion,
      mobileLabel: P.colPortion,
      align: "right",
      cell: recipe => recipe.foodCost?.amount != null ? <TableMoney value={recipe.foodCost.amount} portion /> : "—",
    },
    {
      id: "price",
      header: P.colPrice,
      mobileLabel: P.colPrice,
      compare: (a, b) => a.selling_price - b.selling_price,
      align: "right",
      price: true,
      className: "font-semibold",
      cell: recipe => <TableMoney value={recipe.selling_price} />,
    },
    {
      id: "cost",
      header: P.colFoodCost,
      mobileLabel: P.colFoodCost,
      cell: recipe => {
        const percent = recipe.foodCost?.percent ?? null;
        return (
          <div>
            <RecipeFoodCostCell percent={percent ?? undefined} cost={recipe.foodCost?.amount} target={target} className="max-md:flex-wrap" />
            {isWithinVenueTarget(percent, target) ? <p className="text-ui-xs text-text-3">{P.inTarget}</p> : null}
          </div>
        );
      },
    },
    {
      id: "suggested",
      header: P.colSuggested,
      mobileLabel: P.colSuggestedMobile,
      align: "right",
      cell: recipe => {
        const percent = recipe.foodCost?.percent ?? null;
        const suggestion = isOverVenueTarget(percent, target) ? suggestedPrice(recipe.foodCost?.amount, target) : null;
        return suggestion != null ? <TableMoney value={suggestion} /> : null;
      },
    },
    {
      id: "updated_at",
      header: P.colUpdated,
      className: "hide-m whitespace-nowrap text-text-2",
      compare: (a, b) => String(a.updated_at ?? "").localeCompare(String(b.updated_at ?? "")),
      cell: recipe => formatDateSr(recipe.updated_at),
    },
    {
      id: "actions",
      header: "Akcije",
      mobileLabel: null,
      mobileSlot: "corner",
      cell: recipe => (
        <div className="flex items-center gap-1 md:justify-end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button type="button" className="icon-btn focus-ring size-11" aria-label={`Akcije: ${recipe.name}`}>
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>{recipe.name}</DropdownMenuLabel>
              <DropdownMenuItem render={<Link href={`/scaler/${recipe.id}`} />}>
                <Scale aria-hidden="true" />
                {P.scale}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DeleteRecipeButton menuItem recipeId={recipe.id} recipeName={recipe.name} onDeleted={handleDeleted} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  function openCreate() {
    if (isFree && knownTotal >= FREE_MAX_RECIPES) {
      showFreeLimit("FREE_LIMIT_RECIPES");
      return;
    }
    setOpen(true);
  }

  function handleCreated(recipe: CreatedRecipeSummary) {
    invalidateLists();
    if (!debouncedQuery && page === 0) {
      queryClient.setQueryData<RecipeListPageResult>(listKey, (prev) => {
        const base = prev ?? emptyPage(listSort);
        const row: RecipeListItem = {
          id: recipe.id,
          name: recipe.name,
          venue_id: recipe.venue_id,
          portions: recipe.portions,
          selling_price: recipe.selling_price,
          description: recipe.description ?? null,
        };
        return {
          ...base,
          totalCount: base.totalCount + 1,
          rows: [row, ...base.rows.filter((r) => r.id !== recipe.id)].slice(0, base.pageSize),
        };
      });
    }
  }

  function handleDeleted(recipeId: string) {
    queryClient.setQueryData<RecipeListPageResult>(listKey, (prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        totalCount: Math.max(0, prev.totalCount - 1),
        rows: prev.rows.filter((row) => row.id !== recipeId),
      };
    });
    invalidateLists();
  }

  const visibleRecipes = recipes;
  const rangeLabel = venueTargetLabel(target);
  const mid = (target.min + target.max) / 2;
  const avgPct = stats?.avgFoodCostPct ?? null;
  const fmtPct = (value: number) => new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const isEmpty = !showLoadError && totalCount === 0 && !hasQuery && chip === "all";
  const recipeCount = chip === "all" && !hasQuery ? totalCount : allCount;

  return (
    <SpotlightGroup className={cn("ws-page", styles.page)}>
      <WorkspaceHero
        id="recipes-title"
        title={P.title}
        pill={!isEmpty ? P.leadCount.replace("{n}", String(recipeCount)) : null}
        lead={(isEmpty
          ? [P.leadEmpty]
          : [avgPct != null ? P.leadAvg.replace("{x}", fmtPct(avgPct)) : null, P.leadTarget.replace("{range}", rangeLabel)]
        ).filter(Boolean).join(" · ")}
        /* Empty state: the one solid button lives in the empty card (M README). */
        actions={!showLoadError && !isEmpty ? (
          <PrimaryButton
            type="button"
            className={cn("fx-shine", styles.cta)}
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
            onClick={openCreate}
          >
            {P.newRecipe}
          </PrimaryButton>
        ) : undefined}
        icon={<BookOpen />}
        orbit={[<Flame key="f" />, <Calculator key="c" />, <Scale key="s" />]}
      />

      {!showLoadError && !isEmpty ? <UsageStrip
        label={P.meterLabel}
        title={P.upsellTitle}
        text={P.upsellText}
        used={knownTotal}
        max={FREE_MAX_RECIPES}
        isPremium={isPremium}
        unlockPlan={minPlanFor("allergens") ?? "pro"}
      /> : null}

      {!showLoadError ? (
        <div className={cn("stock-kpis", styles.kpis)}>
          <KpiCard
            label={P.kpiCount}
            icon={<BookOpen />}
            value={recipeCount}
            hint={isFree ? P.kpiCountFree : P.kpiCountUnlimited}
          />
          <KpiCard
            label={P.kpiPortion}
            icon={<Calculator />}
            value={stats?.avgPortionCost != null ? formatDinPortion(stats.avgPortionCost) : "—"}
            suffix={stats?.avgPortionCost != null ? "din" : undefined}
            hint={P.kpiPortionFoot}
          />
          <KpiCard
            label={P.kpiFoodCost}
            icon={<Flame />}
            value={avgPct != null ? `${fmtPct(avgPct)}%` : "—"}
            tone={avgPct != null && isOverVenueTarget(avgPct, target) ? "warn" : undefined}
            hint={P.kpiFoodCostFoot.replace("{range}", rangeLabel)}
          />
          <KpiCard
            label={P.kpiOver}
            icon={<AlertTriangle />}
            value={stats?.overTarget ?? 0}
            suffix={P.kpiOverUnit}
            tone={(stats?.overTarget ?? 0) > 0 ? "warn" : undefined}
            hint={P.kpiOverFoot}
          />
        </div>
      ) : null}

      {showLoadError ? (
        <RouteError message={sr.listStates.recipes.error} />
      ) : (
        <>
        <BentoCard
          data-spotlight
          className={cn("ws-panel fx-spot-border", styles.panel)}
          headerClassName="ws-panel-head"
          header={(
            <FilterBar
              className="ws-fbar"
              activeCount={chip === "over" ? 1 : 0}
              search={
                <div className="field-input">
                  <Search className="size-4" aria-hidden="true" />
                  <label htmlFor={searchId} className="sr-only">{P.search}</label>
                  <input
                    id={searchId}
                    ref={searchRef}
                    type="search"
                    defaultValue={queryInput}
                    onChange={(event) => {
                      setQueryInput(event.currentTarget.value);
                    }}
                    placeholder={P.search}
                    aria-busy={listQuery.isFetching || undefined}
                  />
                </div>
              }
              filters={
                <>
                  <button type="button" className="tp-fc focus-ring" aria-pressed={chip === "all"} onClick={() => { setChip("all"); setPage(0); }}>
                    {P.chipAll}<span className="tp-fc-n">{knownTotal}</span>
                  </button>
                  <span className="tp-vsep" aria-hidden="true" />
                  <button type="button" className="tp-fc focus-ring" data-tone="warn" aria-pressed={chip === "over"} onClick={() => { setChip("over"); setPage(0); }}>
                    {P.chipOver}{stats?.overTarget ? <span className="tp-fc-n">{stats.overTarget}</span> : null}
                  </button>
                </>
              }
            />
          )}
          flush={visibleRecipes.length > 0}
          bodyClassName="min-w-0"
          footer={isEmpty ? undefined : (
            <>
              <span>{P.footer.replace("{mid}", new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 1 }).format(mid))}</span>
              <WorkspacePagination page={page} pageCount={pageCount} goToPage={goToPage} />
            </>
          )}
        >
          {isEmpty ? (
            <EmptyState
              icon={<BookOpen className="size-7" aria-hidden="true" />}
              title={P.emptyTitle}
              description={P.emptyBody}
              actionLabel={P.newRecipe}
              onAction={openCreate}
            />
          ) : visibleRecipes.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-7" aria-hidden="true" />}
              title={chip === "over" && !hasQuery ? P.filterEmpty : sr.listStates.noResults}
              actionLabel={sr.listStates.clearSearch}
              onAction={() => {
                setChip("all");
                setQueryInput("");
                setDebouncedQuery("");
                setPage(0);
                if (searchRef.current) {
                  searchRef.current.value = "";
                  searchRef.current.focus();
                }
              }}
            />
          ) : (
            <DataTable
              columns={columns}
              rows={visibleRecipes}
              rowKey={recipe => recipe.id}
              rowLabel={recipe => recipe.name}
              label={P.title}
              scrollRef={scrollRef}
              sort={sort}
              onSortChange={next => {
                setSort(next);
                setPage(0);
              }}
              onRowClick={recipe => router.push(`/recipes/${recipe.id}`)}
              stacked
            />
          )}
        </BentoCard>
        </>
      )}

      <CreateRecipeSheet
        open={open}
        onClose={() => setOpen(false)}
        venueId={venueId}
        currentCount={knownTotal}
        onCreated={handleCreated}
      />
      <RecipeFoodCostDialog
        recipe={selectedRecipe}
        canSeeInsights={canSeeInsights}
        onClose={() => setSelectedRecipeId(null)}
      />
    </SpotlightGroup>
  );
}
