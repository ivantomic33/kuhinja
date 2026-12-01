/**
 * Cook (kuvar) recipe data. Only the cook RPCs are used (§6.3) and every row is
 * re-built from an explicit allow-list, so a price column can never reach the
 * cook's HTML / RSC payload even if an RPC changed.
 */
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export const COOK_MIN_PORTIONS = 1;
export const COOK_MAX_PORTIONS = 500;

export type CookRecipeRow = {
  id: string;
  name: string;
  portions: number;
  ingredientCount: number;
  allergens: string[];
  updatedAt: string | null;
};

export type CookRecipeItem = { name: string; qty: number; unit: string };

export type CookRecipeDetail = {
  id: string;
  name: string;
  description: string | null;
  portions: number;
  updatedAt: string | null;
  allergens: string[];
  items: CookRecipeItem[];
};

const num = (value: unknown, fallback = 0) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const str = (value: unknown) => (typeof value === "string" ? value : "");
const strList = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

export function toCookRecipeRow(raw: Record<string, unknown>): CookRecipeRow {
  return {
    id: str(raw.id),
    name: str(raw.name),
    portions: Math.max(1, num(raw.portions, 1)),
    ingredientCount: Math.max(0, Math.trunc(num(raw.ingredient_count))),
    allergens: strList(raw.allergens),
    updatedAt: typeof raw.updated_at === "string" ? raw.updated_at : null,
  };
}

export function toCookRecipeDetail(raw: Record<string, unknown>): CookRecipeDetail {
  const items = Array.isArray(raw.items) ? (raw.items as Record<string, unknown>[]) : [];
  return {
    id: str(raw.id),
    name: str(raw.name),
    description: typeof raw.description === "string" ? raw.description : null,
    portions: Math.max(1, num(raw.portions, 1)),
    updatedAt: typeof raw.updated_at === "string" ? raw.updated_at : null,
    allergens: strList(raw.allergens),
    items: items.map((item) => ({ name: str(item.name), qty: num(item.qty), unit: str(item.unit) })),
  };
}

export async function loadCookRecipes(
  supabase: ServerClient,
  workspaceId: string,
): Promise<{ rows: CookRecipeRow[]; error: boolean }> {
  const { data, error } = await supabase.rpc("cook_recipes", { p_workspace_id: workspaceId });
  if (error) return { rows: [], error: true };
  return { rows: ((data ?? []) as Record<string, unknown>[]).map(toCookRecipeRow), error: false };
}

export async function loadCookRecipeDetail(
  supabase: ServerClient,
  recipeId: string,
): Promise<CookRecipeDetail | null> {
  const { data, error } = await supabase.rpc("cook_recipe_detail", { p_recipe_id: recipeId });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return null;
  return toCookRecipeDetail(row as Record<string, unknown>);
}

/** item.qty × n / recipe.portions (§9.2). */
export function scaleCookQty(qty: number, recipePortions: number, portions: number): number {
  const base = recipePortions > 0 ? recipePortions : 1;
  return (qty * portions) / base;
}

export function clampCookPortions(value: number): number {
  if (!Number.isFinite(value)) return COOK_MIN_PORTIONS;
  return Math.min(COOK_MAX_PORTIONS, Math.max(COOK_MIN_PORTIONS, Math.round(value)));
}

/** `dd.mm.yyyy.` in Europe/Belgrade. */
export function formatDotDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("sr-Latn-RS", {
    timeZone: "Europe/Belgrade",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}.`;
}

/** Preparation text: numbered list when it starts with "1.", else paragraphs. */
export function preparationBlocks(text: string | null): { ordered: boolean; lines: string[] } {
  const lines = (text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const ordered = /^1\.\s*/.test(lines[0] ?? "");
  return {
    ordered,
    lines: ordered ? lines.map((line) => line.replace(/^\d+\.\s*/, "")) : lines,
  };
}
