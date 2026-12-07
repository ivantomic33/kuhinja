import "server-only";

import type { RecipePreview } from "@/components/offline/RecentRecipesCard";
import type { CachedIngredient, CachedTemplateSummary } from "@/lib/offline/cache";
import type { CalcUnit } from "@/lib/calc/foodcost";
import { getEntitlements, isUnlimited, type PlanId } from "@/lib/plan/entitlements";
import { formatSaleDateDisplay } from "@/lib/pos-import/date";
import { dayLong } from "@/lib/schedule/math";
import * as sr from "@/lib/i18n/sr";
import { belgradeDateString } from "@/lib/waste/period";
import {
  VENUE_TARGET_COLUMNS,
  venueFoodCostTarget,
  type VenueFoodCostTarget,
} from "@/lib/venues/food-cost-target";
import type { createClient } from "@/lib/supabase/server";
import { sharedTrebovanjeCount } from "@/lib/trebovanje/load";
import {
  buildAttention,
  computePortionCosts,
  openPurchaseOrders,
  priceChanges,
  summarizeStock,
  type AttentionItem,
  type PoStatus,
  type PricePoint,
  type TablaPriceChange,
  type TablaPurchaseOrder,
  type TablaRecipe,
  type TablaRecipeItem,
  type TablaStock,
} from "./tabla";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type TemplateSeedRow = CachedTemplateSummary & { itemCount?: number; totalMinutes?: number };

export type DashboardData = {
  firstName: string;
  greeting: string;
  plan: PlanId;
  /** "Ponedeljak, 30.11.2026." in Europe/Belgrade. */
  todayLabel: string;
  venueName: string | null;
  /** Venues in the active venue's workspace (subtitle on Business only). */
  venueCount: number;
  target: VenueFoodCostTarget;
  recipeCount: number | null;
  /** All ingredients visible to the caller (count of the query, not the 100-row seed). */
  ingredientCount: number | null;
  stock: TablaStock | null;
  /** Same value as the nav badge (sharedTrebovanjeCount); null when unknown. */
  trebovanjeCount?: number | null;
  orders: { open: number; nacrt: number; poslato: number; recent: TablaPurchaseOrder[] } | null;
  priceChanges: TablaPriceChange[] | null;
  attention: AttentionItem[];
  loadError: boolean;
  /** Offline cache seed (unchanged from the previous dashboard). */
  recipes: RecipePreview[];
  ingredients: CachedIngredient[];
  templates: TemplateSeedRow[];
  onboarding: { hasIngredient: boolean; hasPricedIngredient: boolean; hasRecipe: boolean };
};

/** Streams after the first paint (avg portion KPI, over-target card, checklist step). */
export type DashboardRecipeCosts = {
  recipes: TablaRecipe[];
  /** recipe id → portion cost (din). */
  portionCosts: Record<string, number>;
  /** Ingredient name → first recipe (by name) that uses it (attention "skloni {jelo} sa menija"). */
  usedIn?: Record<string, string>;
};

const greetingHourFormatter = new Intl.DateTimeFormat("sr-Latn", {
  timeZone: "Europe/Belgrade",
  hour: "numeric",
  hourCycle: "h23",
});

export function greetingForHour(hour: number): string {
  if (hour < 12) return sr.dashboard.greetingMorning;
  if (hour < 18) return sr.dashboard.greetingAfternoon;
  return sr.dashboard.greetingEvening;
}

/** "Ponedeljak, 30.11.2026." — weekday from lib/schedule/math dayLong (Monday first). */
export function belgradeTodayLabel(now: Date): string {
  const ymd = belgradeDateString(now);
  const [y, m, d] = ymd.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7;
  return `${dayLong[weekday]}, ${formatSaleDateDisplay(ymd)}`;
}

const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};
const one = <T,>(value: T | T[] | null | undefined): T | null =>
  Array.isArray(value) ? value[0] ?? null : value ?? null;

type VenueRow = {
  id: string;
  name: string | null;
  workspace_id: string | null;
  target_food_cost_min_pct?: unknown;
  target_food_cost_max_pct?: unknown;
};

/**
 * Venue = first venue by created_at (unchanged behaviour). Choosing an active
 * venue / switcher is still an open question (§16 Q18).
 * Falls back to the old column list if the target migration has not run yet.
 */
async function loadVenues(supabase: Supabase, workspaceId: string): Promise<{ rows: VenueRow[]; error: boolean }> {
  const query = (columns: string) =>
    Promise.resolve(supabase.from("venues").select(columns).eq("workspace_id", workspaceId).order("created_at", { ascending: true }).limit(100));
  const res = await query(`id, name, workspace_id, ${VENUE_TARGET_COLUMNS}`);
  if (res.error && (res.error as { code?: string }).code === "42703") {
    const legacy = await query("id, name, workspace_id");
    return { rows: (legacy.data ?? []) as unknown as VenueRow[], error: Boolean(legacy.error) };
  }
  return { rows: (res.data ?? []) as unknown as VenueRow[], error: Boolean(res.error) };
}

async function loadStock(supabase: Supabase, venueId: string, plan: PlanId): Promise<TablaStock | null> {
  const { data, error } = await supabase
    .from("stock_levels")
    .select("qty, min_qty, used_today, used_on, ingredients ( name, unit )")
    .eq("venue_id", venueId);
  if (error) return null;
  type Row = { qty: unknown; min_qty: unknown; used_today: unknown; used_on: string | null; ingredients: unknown };
  return summarizeStock(((data ?? []) as Row[]).map((row) => {
    const ingredient = one(row.ingredients as { name?: string; unit?: string } | null);
    return {
      name: ingredient?.name ?? "—",
      unit: ingredient?.unit ?? "",
      qty: num(row.qty),
      min: num(row.min_qty),
      usedToday: num(row.used_today),
      usedOn: row.used_on,
    };
  }), plan);
}

async function loadOrders(supabase: Supabase, workspaceId: string | null): Promise<DashboardData["orders"]> {
  // purchase_orders RLS already scopes to the caller's workspaces; the
  // workspace filter pins the list to the active venue's workspace.
  const openQuery = supabase.from("purchase_orders").select("status").in("status", ["nacrt", "poslato"]);
  const recentQuery = supabase
    .from("purchase_orders")
    .select("id, number, status, created_at, sent_at, received_at, suppliers ( name ), purchase_order_items ( count )");
  const [openRes, recentRes] = await Promise.all([
    (workspaceId ? openQuery.eq("workspace_id", workspaceId) : openQuery).limit(1000),
    (workspaceId ? recentQuery.eq("workspace_id", workspaceId) : recentQuery)
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  // RLS (chef+) may hide orders from cooks: treat as empty, never crash.
  if (openRes.error || recentRes.error) return { open: 0, nacrt: 0, poslato: 0, recent: [] };
  type Recent = {
    id: string; number: unknown; status: PoStatus; created_at: string;
    sent_at: string | null; received_at: string | null; suppliers: unknown; purchase_order_items: unknown;
  };
  const recent = ((recentRes.data ?? []) as Recent[]).map((row): TablaPurchaseOrder => ({
    id: row.id,
    number: num(row.number),
    status: row.status,
    supplierName: one(row.suppliers as { name?: string } | null)?.name ?? null,
    itemCount: num(one(row.purchase_order_items as { count?: number } | null)?.count),
    createdAt: row.created_at,
    sentAt: row.sent_at,
    receivedAt: row.received_at,
  }));
  return { ...openPurchaseOrders((openRes.data ?? []) as { status: PoStatus }[]), recent };
}

/** ~37 chars per encoded UUID → ~5.5 KB of ids per request. */
const PRICE_ID_CHUNK = 150;

async function loadPriceChanges(supabase: Supabase, venueId: string, now: Date): Promise<TablaPriceChange[] | null> {
  const ingredientsRes = await supabase
    .from("ingredients")
    .select("id, name, unit")
    .eq("venue_id", venueId)
    .limit(2000);
  if (ingredientsRes.error) return null;
  const meta = new Map<string, { name: string; unit: string }>();
  for (const row of (ingredientsRes.data ?? []) as { id: string; name: string; unit: string }[]) {
    meta.set(row.id, { name: row.name, unit: row.unit });
  }
  if (meta.size === 0) return [];
  const from = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  // Venue filter via join: an `.in()` with every ingredient id overflows undici's
  // header limit (PostgREST echoes the URL in Content-Location) and postgrest-js
  // retries it 3× with backoff, ~12 s per dashboard render.
  const windowRes = await supabase
    .from("ingredient_price_history")
    .select("ingredient_id, price, recorded_at, ingredients!inner(venue_id)")
    .eq("ingredients.venue_id", venueId)
    .gte("recorded_at", from)
    .order("recorded_at", { ascending: false })
    .limit(1000);
  if (windowRes.error) return null;
  const toPoint = (row: { ingredient_id: string; price: unknown; recorded_at: string }): PricePoint => ({
    ingredientId: row.ingredient_id, price: num(row.price), recordedAt: row.recorded_at,
  });
  const inWindow = ((windowRes.data ?? []) as Parameters<typeof toPoint>[0][]).map(toPoint);
  const changed = [...new Set(inWindow.map((point) => point.ingredientId))];
  let before: PricePoint[] = [];
  if (changed.length > 0) {
    // Bounded queries for the last point before the window ("Bilo"), in id
    // chunks so the URL stays under the header limit (see above).
    const chunks: string[][] = [];
    for (let i = 0; i < changed.length; i += PRICE_ID_CHUNK) chunks.push(changed.slice(i, i + PRICE_ID_CHUNK));
    const priorResults = await Promise.all(chunks.map((ids) => supabase
      .from("ingredient_price_history")
      .select("ingredient_id, price, recorded_at")
      .in("ingredient_id", ids)
      .lt("recorded_at", from)
      .order("recorded_at", { ascending: false })
      .limit(Math.min(1000, ids.length * 5))));
    before = priorResults.flatMap((res) => ((res.data ?? []) as Parameters<typeof toPoint>[0][]).map(toPoint));
  }
  return priceChanges(inWindow, before, meta);
}

async function loadRecipeCosts(supabase: Supabase, venueId: string | null): Promise<DashboardRecipeCosts> {
  if (!venueId) return { recipes: [], portionCosts: {} };
  const recipesRes = await supabase
    .from("recipes")
    .select("id, name, portions, selling_price_net")
    .eq("venue_id", venueId)
    .limit(2000);
  const recipes: TablaRecipe[] = ((recipesRes.data ?? []) as {
    id: string; name: string; portions: unknown; selling_price_net: unknown;
  }[]).map((row) => ({
    id: row.id,
    name: row.name,
    portions: num(row.portions),
    sellingPriceNet: row.selling_price_net == null ? null : num(row.selling_price_net),
  }));
  if (recipes.length === 0) return { recipes, portionCosts: {} };
  const itemsRes = await supabase
    .from("recipe_items")
    .select("recipe_id, quantity, ingredients ( name, unit, price, waste_percent )")
    .in("recipe_id", recipes.map((recipe) => recipe.id));
  const items: TablaRecipeItem[] = [];
  const recipeName = new Map(recipes.map((recipe) => [recipe.id, recipe.name]));
  const usedIn: Record<string, string> = {};
  for (const row of (itemsRes.data ?? []) as { recipe_id: string; quantity: unknown; ingredients: unknown }[]) {
    const ingredient = one(row.ingredients as { name?: string; unit: CalcUnit; price: unknown; waste_percent: unknown } | null);
    if (!ingredient) continue;
    const dish = recipeName.get(row.recipe_id);
    if (ingredient.name && dish && (!usedIn[ingredient.name] || dish.localeCompare(usedIn[ingredient.name]!, "sr") < 0)) {
      usedIn[ingredient.name] = dish;
    }
    items.push({
      recipeId: row.recipe_id,
      quantity: num(row.quantity),
      unit: ingredient.unit,
      price: num(ingredient.price),
      wastePercent: num(ingredient.waste_percent),
    });
  }
  return { recipes, portionCosts: Object.fromEntries(computePortionCosts(recipes, items)), usedIn };
}

type UserLike = { email?: string | null; user_metadata?: Record<string, unknown> } | null;

/**
 * One round of parallel loads. Venue-scoped reads start as soon as the venue
 * resolves; recipe costs stream separately so the header and stock never wait
 * on them.
 */
export async function loadDashboard(input: {
  supabase: Supabase;
  user: Promise<UserLike>;
  plan: Promise<PlanId>;
  workspaceId: string | null;
  now?: Date;
}): Promise<{ data: DashboardData; venueId: string | null; recipeCosts: Promise<DashboardRecipeCosts> }> {
  const { supabase } = input;
  const now = input.now ?? new Date();

  const workspaceId = input.workspaceId ?? "00000000-0000-0000-0000-000000000000";
  const venues = loadVenues(supabase, workspaceId);
  const venue = venues.then(({ rows }) => rows[0] ?? null);
  const recipeCosts = venue
    .then((row) => loadRecipeCosts(supabase, row?.id ?? null))
    .catch((): DashboardRecipeCosts => ({ recipes: [], portionCosts: {} }));

  const venueScoped = Promise.all([venue, input.plan]).then(async ([row, plan]) => {
    if (!row) return { stock: null, orders: null, prices: null, trebovanjeCount: null };
    const entitlements = getEntitlements(plan);
    const [stock, orders, prices, trebovanjeCount] = await Promise.all([
      loadStock(supabase, row.id, plan).catch(() => null),
      entitlements.purchaseOrders ? loadOrders(supabase, row.workspace_id).catch(() => null) : null,
      entitlements.priceHistory ? loadPriceChanges(supabase, row.id, now).catch(() => null) : null,
      row.workspace_id ? sharedTrebovanjeCount(row.workspace_id).catch(() => null) : null,
    ]);
    return { stock, orders, prices, trebovanjeCount };
  });

  const [user, plan, venueRes, scoped, recipesRes, ingredientsRes, templatesRes] = await Promise.all([
    input.user,
    input.plan,
    venues,
    venueScoped,
    supabase
      .from("recipes")
      .select("id, name, venue_id, portions, selling_price, description", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase
      .from("ingredients")
      .select("id, venue_id, name, unit, price, waste_percent, notes", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true })
      .limit(100),
    supabase
      .from("checklist_templates")
      .select("id, name, venue_id, items")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false }),
  ]);

  const activeVenue = venueRes.rows[0] ?? null;
  const venueCount = activeVenue
    ? venueRes.rows.filter((row) => row.workspace_id === activeVenue.workspace_id).length
    : 0;

  const firstName =
    ((user?.user_metadata?.full_name as string | undefined) || user?.email || sr.app.name)
      .trim()
      .split(/\s+/)[0]
      ?.trim() || sr.app.name;

  const recipes: RecipePreview[] = ((recipesRes.data ?? []) as RecipePreview[]).map((row) => ({
    ...row,
    portions: num(row.portions) || 1,
    selling_price: num(row.selling_price),
  }));
  const ingredients: CachedIngredient[] = ((ingredientsRes.data ?? []) as CachedIngredient[]).map((row) => ({
    id: row.id,
    venue_id: row.venue_id,
    name: row.name,
    unit: row.unit,
    price: num(row.price),
    waste_percent: num(row.waste_percent),
    notes: row.notes,
  }));
  const templates: TemplateSeedRow[] = ((templatesRes.data ?? []) as {
    id: string; name: string; venue_id: string; items: unknown;
  }[]).map((row) => {
    const items = Array.isArray(row.items) ? row.items : [];
    let totalMinutes: number | undefined;
    for (const item of items) {
      const minutes = item && typeof item === "object" && "minutes" in item ? (item as { minutes?: unknown }).minutes : null;
      if (typeof minutes === "number" && Number.isFinite(minutes)) totalMinutes = (totalMinutes ?? 0) + minutes;
    }
    return { id: row.id, name: row.name, venue_id: row.venue_id, itemCount: items.length, totalMinutes };
  });

  const recipeCount = recipesRes.error ? null : recipesRes.count ?? recipes.length;
  const attention = buildAttention({
    plan,
    stock: scoped.stock ?? { rows: [], critCount: 0, tracked: 0 },
    priceChanges: scoped.prices ?? [],
    recipeCount,
  });

  const data: DashboardData = {
    firstName,
    greeting: greetingForHour(Number(greetingHourFormatter.format(now))),
    plan,
    todayLabel: belgradeTodayLabel(now),
    venueName: activeVenue?.name ?? null,
    venueCount: isUnlimited(getEntitlements(plan).maxLocations) ? venueCount : 1,
    target: venueFoodCostTarget(activeVenue),
    recipeCount,
    ingredientCount: ingredientsRes.error ? null : ingredientsRes.count ?? ingredients.length,
    stock: scoped.stock,
    trebovanjeCount: scoped.trebovanjeCount,
    orders: scoped.orders,
    priceChanges: scoped.prices,
    attention,
    loadError: Boolean(venueRes.error || recipesRes.error || ingredientsRes.error || templatesRes.error),
    recipes,
    ingredients,
    templates,
    onboarding: {
      hasIngredient: ingredients.length > 0,
      hasPricedIngredient: ingredients.some((row) => row.price > 0),
      hasRecipe: recipes.length > 0,
    },
  };

  return { data, venueId: activeVenue?.id ?? null, recipeCosts };
}
