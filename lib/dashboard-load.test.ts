import type { ReactElement } from "react";
import type { DehydratedState } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import DashboardPage from "@/app/(app)/dashboard/page";
import type { DashboardClientProps, DashboardData } from "@/components/dashboard/DashboardClient";
import { createClient } from "@/lib/supabase/server";
import type { PlanId } from "@/lib/plan/entitlements";

const plan = vi.hoisted(() => ({ current: "free" as string }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  getServerUser: async () => ({ email: "ivan@example.com", user_metadata: { full_name: "Ivan Tomić" } }),
}));
vi.mock("@/lib/supabase/plan-server", () => ({ getPlan: async () => plan.current }));
vi.mock("@/lib/workspace/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspace/server")>()),
  requirePageRole: async () => null,
}));

type Rendered = ReactElement<{ state: DehydratedState; children: ReactElement<DashboardClientProps> }>;

function mockSupabase(responses: Record<string, unknown>, started: string[]) {
  vi.mocked(createClient).mockResolvedValue({
    from(table: string) {
      let range: "gte" | "lt" | null = null;
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        in: () => query,
        eq: () => query,
        gte: () => { range = "gte"; return query; },
        lt: () => { range = "lt"; return query; },
        then(onFulfilled: (response: unknown) => unknown, onRejected?: (error: unknown) => unknown) {
          started.push(table);
          const key = range ? `${table}:${range}` : table;
          return Promise.resolve(responses[key] ?? { data: [] }).then(onFulfilled, onRejected);
        },
      };
      return query;
    },
  } as unknown as Awaited<ReturnType<typeof createClient>>);
}

const venueRow = { id: "venue", name: "Kafana Primer", workspace_id: "ws", target_food_cost_min_pct: 26, target_food_cost_max_pct: 30 };
const recipes = {
  data: [{ id: "recipe", name: "Supa", portions: 2, selling_price: 120, selling_price_net: 100, venue_id: "venue" }],
  count: 1,
};

beforeEach(() => {
  plan.current = "free";
});

it("loads in parallel, waits for the venue before venue-scoped reads, and streams recipe costs", async () => {
  const venues = Promise.withResolvers<{ data: unknown[] }>();
  const items = Promise.withResolvers<{ data: unknown[] }>();
  const started: string[] = [];
  mockSupabase({
    venues: venues.promise,
    recipes,
    recipe_items: items.promise,
    stock_levels: { data: [
      { qty: 0, min_qty: 1, used_today: 0, used_on: null, ingredients: { name: "Parmezan", unit: "kg" } },
      { qty: 5, min_qty: 1, used_today: 0, used_on: null, ingredients: { name: "Brašno", unit: "kg" } },
    ] },
  }, started);

  const rendering = DashboardPage();
  try {
    await vi.waitFor(() => expect(started).toEqual(expect.arrayContaining([
      "venues", "recipes", "ingredients", "checklist_templates",
    ])));
    expect(started).not.toContain("stock_levels");
    expect(started).not.toContain("recipe_items");
    venues.resolve({ data: [venueRow] });

    const { props } = await rendering as Rendered;
    const dashboard = props.children;
    expect(dashboard.props.venueId).toBe("venue");
    const [query] = props.state.queries;
    expect(query?.queryKey).toEqual(["dashboard", "venue"]);
    const data = query?.state.data as DashboardData;
    expect(data).toMatchObject({
      firstName: "Ivan",
      plan: "free",
      venueName: "Kafana Primer",
      recipeCount: 1,
      target: { min: 26, max: 30 },
      orders: null,
      priceChanges: null,
    });
    // Free: only "gone" stock rows.
    expect(data.stock?.rows.map((row) => row.name)).toEqual(["Parmezan"]);
    expect(data.attention[0]).toMatchObject({ kind: "stockGone", name: "Parmezan" });
    // Pro-only reads never start on Free.
    expect(started).not.toContain("purchase_orders");
    expect(started).not.toContain("ingredient_price_history");

    items.resolve({ data: [{ recipe_id: "recipe", quantity: 2, ingredients: { name: "Šargarepa", unit: "kg", price: 30, waste_percent: 0 } }] });
    await expect(dashboard.props.recipeCosts).resolves.toEqual({
      recipes: [{ id: "recipe", name: "Supa", portions: 2, sellingPriceNet: 100 }],
      portionCosts: { recipe: 30 },
      usedIn: { "Šargarepa": "Supa" },
    });
  } finally {
    venues.resolve({ data: [] });
    items.resolve({ data: [] });
  }
});

it.each<[PlanId, boolean]>([["starter", false], ["pro", true]])(
  "gates purchase orders and price history by entitlements (%s)",
  async (planId, enabled) => {
    plan.current = planId;
    const started: string[] = [];
    const now = Date.now();
    mockSupabase({
      venues: { data: [venueRow] },
      recipes,
      ingredients: { data: [{ id: "ing", name: "Kajmak", unit: "kg", price: 1300, waste_percent: 0, venue_id: "venue" }] },
      "ingredient_price_history:gte": { data: [{ ingredient_id: "ing", price: 1300, recorded_at: new Date(now - 86_400_000).toISOString() }] },
      "ingredient_price_history:lt": { data: [{ ingredient_id: "ing", price: 1200, recorded_at: new Date(now - 40 * 86_400_000).toISOString() }] },
      purchase_orders: { data: [{ id: "po", number: 14, status: "nacrt", created_at: new Date(now).toISOString(), sent_at: null, received_at: null, suppliers: { name: "Mesara" }, purchase_order_items: [{ count: 6 }] }] },
    }, started);

    const { props } = await DashboardPage() as Rendered;
    const data = props.state.queries[0]?.state.data as DashboardData;
    expect(started.includes("purchase_orders")).toBe(enabled);
    expect(started.includes("ingredient_price_history")).toBe(enabled);
    if (enabled) {
      expect(data.orders).toMatchObject({ open: 1, nacrt: 1, poslato: 0 });
      expect(data.orders?.recent[0]).toMatchObject({ number: 14, supplierName: "Mesara", itemCount: 6 });
      expect(data.priceChanges?.[0]).toMatchObject({ name: "Kajmak", before: 1200, now: 1300 });
      expect(data.attention.some((item) => item.kind === "priceUp")).toBe(true);
    } else {
      expect(data.orders).toBeNull();
      expect(data.priceChanges).toBeNull();
    }
  },
);
