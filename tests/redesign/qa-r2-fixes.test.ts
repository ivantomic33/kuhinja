import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FoodCostCell } from "@/components/ui/FoodCostCell";
import { CookRecipes } from "@/components/recipes/CookRecipes";
import { MyShiftsEmpty } from "@/components/schedule/MyShiftsEmpty";
import { ShiftEmpty } from "@/components/shift/ShiftEmpty";
import { ToastProvider } from "@/components/ui/Toast";
import { cookSr } from "@/lib/i18n/cook";
import { myShiftsSr, shiftPageSr } from "@/lib/i18n/people-pages";
import { sr } from "@/lib/i18n/sr";

// QA run 2026-12-01 round 2: NOVO-1…NOVO-4 and O-1.
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {}, replace() {} }) }));

const { tables } = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]> }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      const query = {
        select: () => query, order: () => query, limit: () => query, eq: () => query, in: () => query,
        then(onFulfilled: (value: unknown) => unknown, onRejected?: (error: unknown) => unknown) {
          return Promise.resolve({ data: tables[table] ?? [], error: null }).then(onFulfilled, onRejected);
        },
      };
      return query;
    },
  }),
  getServerUser: async () => null,
}));
vi.mock("@/lib/workspace/server", () => ({ requirePageRole: async () => null }));
vi.mock("@/components/stock/StockWorkspace", () => ({ StockWorkspace: () => null }));
vi.mock("@/components/offline/OfflineCacheSeeder", () => ({ OfflineCacheSeeder: () => null }));

it("NOVO-1: the Recepti food-cost cell shows the portion cost with 2 decimals", () => {
  const html = renderToStaticMarkup(createElement(FoodCostCell, { percent: 38, cost: 338.37 }));
  expect(html).toContain("338,37 din");
  expect(html).not.toMatch(/>338 din</);
});

it("NOVO-2: Skladište builds the supplier name on first load (same as the client refresh)", async () => {
  tables.venues = [{ id: "venue", stock_levels: [
    { id: "l1", venue_id: "venue", ingredient_id: "bun", qty: 18, min_qty: 40, used_today: 0, used_on: "2026-12-01", storage_location: "magacin" },
  ] }];
  tables.ingredients = [{ id: "bun", venue_id: "venue", name: "Lepinja", unit: "kom", price: 25, waste_percent: 0, notes: null, supplier: { name: "Pekara Kod Mileta" } }];
  const { default: SkladistePage } = await import("@/app/(app)/skladiste/page");
  const tree = await SkladistePage();
  const children = (tree as ReactElement<{ children: ReactNode[] }>).props.children;
  const workspace = children.find((child) => isValidElement(child) && "initialRows" in (child.props as object)) as ReactElement<{ initialRows: { name: string; supplierName?: string | null; location?: string | null }[] }>;
  expect(workspace.props.initialRows).toEqual([expect.objectContaining({ name: "Lepinja", supplierName: "Pekara Kod Mileta" })]);
});

it("NOVO-3: a cook's empty Recepti keeps the search and filter, message inside the card, no cost copy", () => {
  const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(CookRecipes, { rows: [], selected: null })));
  expect(html).toContain(`placeholder="${cookSr.recipes.search}"`);
  expect(html).toContain(sr.listStates.recipes.empty);
  expect(html).toContain(cookSr.recipes.emptyDescription);
  expect(html).not.toContain("trošak porcije");
});

describe("NOVO-4: a cook's empty Moje smene", () => {
  it("keeps the 3 KPIs and the 7-day week strip with the message inside the card", () => {
    const html = renderToStaticMarkup(createElement(MyShiftsEmpty, { today: "2026-12-01" }));
    for (const label of [myShiftsSr.kpiHours, myShiftsSr.kpiNext, myShiftsSr.kpiFree]) expect(html).toContain(label);
    expect(html).toContain(myShiftsSr.kpiNextNone);
    expect(html.match(/<li class="r-myday/g)?.length).toBe(7);
    expect(html).toContain("Uto · danas");
    expect(html).toMatch(/r-my-card[\s\S]*Šef te još nije dodao u raspored\./);
  });
});

describe("O-1: empty Smena keeps the running-shift layout", () => {
  it.each([true, false])("isChef=%s: progress, checklist card, Na smeni, Fali za danas and Kraj smene", (isChef) => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ShiftEmpty, { isChef, venueId: "venue", todayLabel: "Utorak, 01.12.2026." })));
    for (const text of ["Priprema 0/0", shiftPageSr.emptyTitle, shiftPageSr.onShift, shiftPageSr.shortages, shiftPageSr.endTitle, shiftPageSr.endButton]) {
      expect(html).toContain(text);
    }
    expect(html.includes(shiftPageSr.newTemplate)).toBe(isChef);
    expect(html.includes(shiftPageSr.emptyCook)).toBe(!isChef);
    expect(html).not.toContain(shiftPageSr.enterSales);
  });
});
