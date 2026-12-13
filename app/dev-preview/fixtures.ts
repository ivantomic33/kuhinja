import type { BriefExtras } from "@/lib/dashboard/brief-server";
import type { HeroSale } from "@/lib/dashboard/hero";
import type { HeroSales } from "@/lib/dashboard/hero-server";
import { foodCostPercentFromPrices } from "@/lib/calc/foodcost";
import type { RecipeListPageResult } from "@/lib/recipes/list-server";
import type { RecipeStats } from "@/lib/recipes/stats";
import { belgradeTodayLabel, greetingForHour, type DashboardData, type DashboardRecipeCosts } from "@/lib/dashboard/load";
import type { TablaToday } from "@/lib/dashboard/today";
import { belgradeDateString } from "@/lib/waste/period";

// Dev-only sample data for /dev-preview (the page 404s outside `next dev`; never shipped as UI data).
const RECIPES = [
  { id: "r1", name: "Burger Classic", portions: 1, net: 433, cost: 137 },
  { id: "r2", name: "Pasta Carbonara", portions: 1, net: 400, cost: 132 },
  { id: "r3", name: "Pica Margarita", portions: 1, net: 750, cost: 205 },
  { id: "r4", name: "Cezar salata", portions: 1, net: 540, cost: 148 },
  { id: "r5", name: "Ćevapi 10 kom", portions: 1, net: 620, cost: 240 },
];

function sales(now: Date): HeroSale[] {
  const out: HeroSale[] = [];
  for (let day = 0; day < 90; day++) {
    const date = belgradeDateString(new Date(now.getTime() - day * 86_400_000));
    RECIPES.forEach((recipe, index) => {
      // Deterministic wobble so the chart has shape without randomness between reloads.
      const portions = 6 + ((day * 7 + index * 5) % 11) + (index === 0 ? 8 : 0);
      out.push({ recipeId: recipe.id, saleDate: date, portions, price: recipe.net * 1.2, createdAt: `${date}T12:00:00Z` });
    });
  }
  return out;
}

export function dashboardFixture(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("sr-Latn", { timeZone: "Europe/Belgrade", hour: "numeric", hourCycle: "h23" }).format(now));
  const data: DashboardData = {
    firstName: "dix",
    greeting: greetingForHour(hour),
    plan: "business",
    todayLabel: belgradeTodayLabel(now),
    venueName: "Restoran Novi Sad",
    venueCount: 1,
    target: { min: 28, max: 32 },
    recipeCount: RECIPES.length,
    ingredientCount: 86,
    stock: {
      rows: [{ name: "Paradajz", qty: "4 kg", min: "10 kg", status: "crit", gone: false, remainingShifts: 1, level: 40 }],
      critCount: 1,
      tracked: 24,
    },
    trebovanjeCount: 3,
    orders: { open: 1, nacrt: 1, poslato: 0, recent: [] },
    priceChanges: [{ ingredientId: "i1", name: "Junetina", unit: "kg", before: 1150, now: 1290, changePct: 12.2, date: "08.12.2026" }],
    attention: [
      { kind: "stockUnderShift", severity: "crit", name: "Paradajz", qty: "4 kg", min: "10 kg" },
      { kind: "priceUp", severity: "info", change: { ingredientId: "i1", name: "Junetina", unit: "kg", before: 1150, now: 1290, changePct: 12.2, date: "08.12.2026" } },
    ],
    loadError: false,
    recipes: RECIPES.map((r) => ({ id: r.id, name: r.name, venue_id: "v1", portions: r.portions, selling_price: r.net * 1.2 })),
    ingredients: [],
    templates: [],
    onboarding: { hasIngredient: true, hasPricedIngredient: true, hasRecipe: true },
  };
  const recipeCosts: DashboardRecipeCosts = {
    recipes: RECIPES.map((r) => ({ id: r.id, name: r.name, portions: r.portions, sellingPriceNet: r.net })),
    portionCosts: Object.fromEntries(RECIPES.map((r) => [r.id, r.cost])),
    usedIn: { Paradajz: "Burger Classic" },
  };
  const heroSales: HeroSales = { today: belgradeDateString(now), sales: sales(now) };
  const today: TablaToday = {
    crew: {
      people: [
        { id: "e1", name: "Marko K.", role: "Šef kuhinje", code: "J", time: "08:00–16:00" },
        { id: "e2", name: "Ana P.", role: "Kuvar", code: "P", time: "16:00–00:00" },
      ],
      codes: [{ code: "J", count: 1 }, { code: "P", count: 1 }],
    },
    run: null,
    gap: { title: "Raspored — nema unetih smena za nedelju", text: "Dodaj smene za sledeću nedelju." },
  };
  const brief: BriefExtras = { wasteYesterday: 1250, variance: [] };
  return { data, recipeCosts, heroSales, today, brief };
}

const ALLERGENS: Record<string, string[]> = { r1: ["gluten", "mleko"], r2: ["gluten", "jaja", "mleko"], r3: ["gluten", "mleko"] };

export function recipesFixture(now = new Date()) {
  const rows = RECIPES.map((r, index) => ({
    id: r.id,
    venue_id: "v1",
    name: r.name,
    description: null,
    portions: r.portions,
    selling_price: r.net,
    updated_at: new Date(now.getTime() - index * 2 * 86_400_000).toISOString(),
    foodCost: { amount: r.cost, percent: foodCostPercentFromPrices(r.cost, r.net), insight: null },
    ingredientCount: 4 + index,
    allergens: ALLERGENS[r.id] ?? [],
  }));
  const list: RecipeListPageResult = {
    rows, totalCount: rows.length, page: 0, pageSize: 25, pageCount: 1, query: "",
    sort: { column: "updated_at", direction: "descending" },
  };
  const pcts = rows.map((r) => r.foodCost.percent);
  const stats: RecipeStats = {
    costed: rows.length,
    avgPortionCost: RECIPES.reduce((sum, r) => sum + r.cost, 0) / RECIPES.length,
    avgFoodCostPct: pcts.reduce((sum, p) => sum + p, 0) / pcts.length,
    overTarget: pcts.filter((p) => p > 32).length,
  };
  return { list, stats };
}

export function shiftFixture(now = new Date()) {
  const items = [
    { id: "i1", label: "Pripremi mise en place (povrće, meso, sosovi)", group: "Jutro", minutes: 30 },
    { id: "i2", label: "Proveri stanje zaliha (kritične namirnice)", group: "Jutro" },
    { id: "i3", label: "Pripremi dnevne recepte (burger, carbonara, salate)", group: "Jutro", minutes: 45 },
    { id: "i4", label: "Proveri HACCP listu", group: "Jutro" },
    { id: "i5", label: "Sastanak tima", group: "Jutro", minutes: 5 },
  ];
  const startedAt = new Date(now.getTime() - 2 * 3_600_000).toISOString();
  const run = {
    id: "run1", venue_id: "v1", template_id: "t1", user_id: "u1", status: "active" as const,
    checked_item_ids: ["i1", "i2", "i3"], started_at: startedAt, completed_at: null,
  };
  const crew = {
    myShift: "J" as const,
    current: { code: "J" as const, people: [{ name: "Marko K.", role: "Šef kuhinje" }, { name: "Ana P.", role: "Kuvar" }, { name: "Ivan T.", role: "Pomoćni kuvar" }] },
    next: { code: "P" as const, names: ["Jovana M.", "Luka S."] },
  };
  const shortages = [{ ingredientId: "g1", name: "Paradajz", unit: "kg", qty: 4, status: "nisko" as const }];
  return { items, run, crew, shortages, checkedAt: { i1: startedAt, i2: startedAt, i3: startedAt } };
}

export function scheduleFixture(now = new Date()): import("@/lib/schedule/types").ScheduleWeek {
  const today = belgradeDateString(now);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = belgradeDateString(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000));
  const day = (n: number) => belgradeDateString(new Date(new Date(`${monday}T12:00:00Z`).getTime() + n * 86_400_000));
  const employees = [
    { id: "e1", full_name: "Marko Kovač", role: "Šef kuhinje", hourly_rate_rsd: 900 },
    { id: "e2", full_name: "Ana Petrović", role: "Kuvar", hourly_rate_rsd: 650 },
    { id: "e3", full_name: "Ivan Tomić", role: "Pomoćni kuvar", hourly_rate_rsd: 500 },
  ];
  const plan: Array<[string, string]> = [["e1", "JJJJJOO"], ["e2", "PPPPPOO"], ["e3", "JJOJJPO"]];
  const assignments = plan.flatMap(([employee_id, codes]) => [...codes].map((code, i) => ({
    employee_id, date: day(i), code: code as import("@/lib/schedule/types").ShiftCode, custom_start: null, custom_end: null,
  })));
  return {
    mode: "owner", plan: "business", venue: { id: "v1", name: "Restoran Novi Sad" },
    locations: [{ id: "v1", name: "Restoran Novi Sad", employeeCount: 3 }],
    monday, today, employees, assignments, shiftTimes: null, publication: null,
    requests: [], coworkers: [], notifications: [],
  };
}

export function popisRowsFixture(): import("@/lib/stock/types").StockRow[] {
  const today = belgradeDateString(new Date());
  const row = (id: string, name: string, unit: import("@/lib/stock/types").StockRow["unit"], qty: number, min: number, price: number, supplierName: string) => ({
    id: `s-${id}`, venueId: "v1", ingredientId: id, name, unit, qty, min, price, usedToday: 0, usedOn: today, hasLevel: true, supplierName,
  });
  return [
    row("i1", "Paradajz", "kg", 4, 10, 180, "Povrće Novak"),
    row("i2", "Govedina mlevena", "kg", 12, 5, 1150, "Mesara Jović"),
    row("i3", "Mocarela", "kg", 6, 3, 980, "Mlekara Lazar"),
    row("i4", "Maslinovo ulje", "l", 8, 2, 1450, "Metro"),
  ];
}
