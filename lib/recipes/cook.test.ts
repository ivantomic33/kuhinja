import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { shouldClearOfflineCache } from "@/components/offline/OfflineRoleGuard";
import {
  clampCookPortions,
  formatDotDate,
  preparationBlocks,
  scaleCookQty,
  toCookRecipeDetail,
  toCookRecipeRow,
} from "./cook";

const { rpc, from, active } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  active: { current: { workspaceId: "ws-1", role: "cook" } as { workspaceId: string; role: string } | null },
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));
vi.mock("@/lib/workspace/server", () => ({ resolveActiveWorkspace: async () => active.current }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  usePathname: () => "/recipes",
}));

const MONEY = /price|cost|selling|predlog|food|999|850|111/i;

describe("cook recipe allow-list", () => {
  it("drops every column that is not on the allow-list", () => {
    const row = toCookRecipeRow({
      id: "r1", name: "Supa", portions: 4, ingredient_count: 3, allergens: ["gluten"], updated_at: "2026-12-01T10:00:00Z",
      selling_price: 999, portion_cost: 111, food_cost_pct: 30,
    });
    expect(Object.keys(row).sort()).toEqual(["allergens", "id", "ingredientCount", "name", "portions", "updatedAt"]);
    expect(JSON.stringify(row)).not.toMatch(MONEY);

    const detail = toCookRecipeDetail({
      id: "r1", name: "Supa", description: "1. Skuvati", portions: 2, updated_at: null, allergens: [],
      selling_price_net: 850, items: [{ name: "Luk", qty: 0.2, unit: "kg", price: 111 }],
    });
    expect(detail.items).toEqual([{ name: "Luk", qty: 0.2, unit: "kg" }]);
    expect(JSON.stringify(detail)).not.toMatch(MONEY);
  });

  it("scales quantities from recipe.portions and clamps the stepper", () => {
    expect(scaleCookQty(0.5, 4, 8)).toBe(1);
    expect(scaleCookQty(3, 0, 2)).toBe(6);
    expect(clampCookPortions(0)).toBe(1);
    expect(clampCookPortions(900)).toBe(500);
  });

  it("formats dates and preparation text", () => {
    expect(formatDotDate("2026-12-01T23:30:00Z")).toBe("02.12.2026.");
    expect(preparationBlocks("1. Iseći\n2. Pržiti")).toEqual({ ordered: true, lines: ["Iseći", "Pržiti"] });
    expect(preparationBlocks("Mešati.\n\nPeći.")).toEqual({ ordered: false, lines: ["Mešati.", "Peći."] });
  });

  it("clears the offline price cache on role change and for a new cook", () => {
    expect(shouldClearOfflineCache(null, "cook")).toBe(true);
    expect(shouldClearOfflineCache(null, "owner")).toBe(false);
    expect(shouldClearOfflineCache("owner", "cook")).toBe(true);
    expect(shouldClearOfflineCache("cook", "chef")).toBe(true);
    expect(shouldClearOfflineCache("cook", "cook")).toBe(false);
  });
});

describe("cook recipes page", () => {
  it("renders only cook RPC data, never reads money tables or seeds the offline cache", async () => {
    active.current = { workspaceId: "ws-1", role: "cook" };
    rpc.mockImplementation(async (name: string) => {
      if (name === "cook_recipes") {
        return { data: [{ id: "r1", name: "Palačinke", portions: 4, ingredient_count: 2, allergens: [], updated_at: "2026-12-01T10:00:00Z" }], error: null };
      }
      if (name === "cook_recipe_detail") {
        return { data: [{ id: "r1", name: "Palačinke", description: "Umutiti.", portions: 4, updated_at: null, allergens: [], items: [{ name: "Brašno", qty: 0.5, unit: "kg" }] }], error: null };
      }
      return { data: null, error: { message: "unexpected" } };
    });
    const { default: RecipesPage } = await import("@/app/(app)/recipes/page");
    const element = await RecipesPage({ searchParams: Promise.resolve({}) });
    const inner = await (element as { type: (p: unknown) => Promise<React.ReactElement>; props: unknown }).type(
      (element as { props: unknown }).props,
    );
    const { ToastProvider } = await import("@/components/ui/Toast");
    const { createElement } = await import("react");
    const html = renderToStaticMarkup(createElement(ToastProvider, null, inner));
    expect(html).toContain("Palačinke");
    expect(html).toContain("Samo za čitanje");
    expect(html).toContain("Brašno");
    expect(html).not.toMatch(/din|Food cost|Cena porcije|Prodajna/i);
    expect(from).not.toHaveBeenCalled();
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["cook_recipes", "cook_recipe_detail"]);
  });
});
