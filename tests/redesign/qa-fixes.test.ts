import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HydrationBoundary, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { IngredientsWorkspace } from "@/components/ingredients/IngredientsWorkspace";
import { PlanProvider } from "@/components/plan/PlanProvider";
import { RecipesWorkspace } from "@/components/recipes/RecipesWorkspace";
import { StockWorkspace } from "@/components/stock/StockWorkspace";
import { ToastProvider } from "@/components/ui/Toast";
import { stockSr } from "@/lib/i18n/stock";
import { sr } from "@/lib/i18n/sr";
import { dehydrateQuery } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { RECIPE_LIST_PAGE_SIZE } from "@/lib/recipes/list-params";
import type { RecipeListPageResult } from "@/lib/recipes/list-server";
import { mergeStockRows } from "@/lib/stock/actions";
import { resolvePlanDetails } from "@/lib/supabase/plan";

// QA run 2026-12-01 (W-01…W-05): render checks for the fixed redesign pages.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("@/lib/recipes/actions", () => ({ listRecipesAction: vi.fn() }));

function render(workspace: ReturnType<typeof createElement>, state?: ReturnType<typeof dehydrateQuery>, plan = "pro") {
  const client = new QueryClient();
  client.setQueryData(queryKeys.plan, { ...resolvePlanDetails(plan as never, null, null), accountName: null, email: null });
  return renderToStaticMarkup(createElement(
    QueryClientProvider,
    { client },
    createElement(PlanProvider, null, createElement(ToastProvider, null,
      state ? createElement(HydrationBoundary, { state }, workspace) : workspace,
    )),
  ));
}

const count = (html: string, text: string) => html.split(text).length - 1;

describe("Skladište (W-04, W-02, W-03)", () => {
  const initialRows = mergeStockRows({
    venueId: "venue",
    ingredients: [
      { id: "bun", name: "Lepinja", unit: "kom", price: 25 },
      { id: "onion", name: "Luk crni", unit: "kg", price: 90 },
      { id: "beef", name: "Junetina", unit: "kg", price: 1150 },
    ],
    levels: [
      { id: "l1", venue_id: "venue", ingredient_id: "bun", qty: 18, min_qty: 40, used_today: 0, used_on: "2026-12-01" },
      { id: "l2", venue_id: "venue", ingredient_id: "onion", qty: 0, min_qty: 2, used_today: 0, used_on: "2026-12-01" },
      { id: "l3", venue_id: "venue", ingredient_id: "beef", qty: 4, min_qty: 3, used_today: 0, used_on: "2026-12-01" },
    ],
  });

  it("shows Nestalo / Nisko / OK chips and no old blocks or extra actions", () => {
    const html = render(createElement(StockWorkspace, { venueId: "venue", initialRows, recipes: Promise.resolve([]) }));
    expect(html).toMatch(/>Nestalo<\/span>/);
    expect(html).toMatch(/>Nisko<\/span>/);
    expect(html).toMatch(/>OK<\/span>/);
    expect(html).not.toContain("Kritično");
    expect(html).not.toContain(stockSr.buyTitle);
    expect(html).not.toContain(stockSr.buyCopy);
    expect(html).not.toContain(">Unesi prodaju<");
    expect(html).not.toContain(stockSr.emptyImport);
    // Header: Otpis + Inventura are desktop-only outline buttons, Dopuni stanje is the one primary.
    expect(html).toMatch(/class="[^"]*hide-m[^"]*"[^>]*>(?:<[^>]+>)*Otpis/);
    expect(html).toContain('class="tp-primary');
  });

  it("empty: ti-form copy, one primary, no Excel import, KPIs stay", () => {
    const noIngredients = render(createElement(StockWorkspace, { venueId: "venue", initialRows: [], recipes: Promise.resolve([]) }));
    expect(noIngredients).toContain(sr.listStates.stock.noIngredients);
    expect(sr.listStates.stock.noIngredients).toBe("Dodaj sastojke pre prve dopune stanja.");
    expect(noIngredients).toContain(stockSr.kpiItems);
    expect(noIngredients).not.toContain('class="tp-primary');

    const noStock = render(createElement(StockWorkspace, {
      venueId: "venue",
      initialRows: mergeStockRows({ venueId: "venue", ingredients: [{ id: "bun", name: "Lepinja", unit: "kom", price: 25 }], levels: [] }),
      recipes: Promise.resolve([]),
    }));
    expect(noStock).toContain(stockSr.emptyLead);
    expect(noStock).toContain(stockSr.emptyTitle);
    expect(noStock).not.toContain(stockSr.emptyImport);
    expect(noStock).toContain(stockSr.kpiValue);
    expect(count(noStock, stockSr.emptyAdd)).toBe(1);
  });

  it("uses ti-form for the stock limit copy", () => {
    expect(stockSr.limitReached).not.toMatch(/Dostigli ste|Nadogradite/);
    expect(stockSr.overLimitBanner).not.toMatch(/Imate/);
  });
});

describe("empty Recepti and Sastojci (W-01): one solid button, KPI strip stays", () => {
  it("Recepti", () => {
    const empty: RecipeListPageResult = {
      rows: [], totalCount: 0, page: 0, pageSize: RECIPE_LIST_PAGE_SIZE, pageCount: 1, query: "",
      sort: { column: "updated_at", direction: "descending" },
    };
    const key = queryKeys.recipesList("venue", { query: "", page: 0, pageSize: empty.pageSize, sort: empty.sort });
    const html = render(createElement(RecipesWorkspace, { canSeeInsights: false, venueId: "venue" }),
      dehydrateQuery(key, empty));
    expect(count(html, ">Novi recept<")).toBe(1);
    expect(html).not.toContain('class="tp-primary');
    expect(html).toContain("Recepata");
    expect(html).toContain("Još nemaš nijedan recept");
  });

  it("Sastojci", () => {
    const html = render(createElement(IngredientsWorkspace), dehydrateQuery(queryKeys.ingredients(null), []));
    expect(count(html, ">Novi sastojak<")).toBe(1);
    expect(html).not.toContain('class="tp-primary');
    expect(html).toContain("Sastojaka");
  });
});
