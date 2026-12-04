import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/schedule/math";
import { belgradeDateString } from "@/lib/waste/period";
import type { HeroSale } from "./hero";

export type HeroSales = { today: string; sales: HeroSale[] } | null;

/**
 * Last 90 Belgrade days of non-undone `recipe_sales` for the venue (hero day,
 * 7-day kv, 7/30/90-day chart). Newest first so a row cap never drops the hero day.
 */
export async function loadHeroSales(supabase: SupabaseClient, venueId: string | null, now = new Date()): Promise<HeroSales> {
  if (!venueId) return null;
  const today = belgradeDateString(now);
  const { data, error } = await supabase
    .from("recipe_sales")
    .select("recipe_id, sale_date, portions, price, created_at")
    .eq("venue_id", venueId)
    .eq("undone", false)
    .gte("sale_date", addDays(today, -89))
    .lte("sale_date", today)
    .order("sale_date", { ascending: false })
    // shortcut: very busy venues can hit the cap and lose the oldest days of the 90-day view; aggregate in SQL if that happens.
    .limit(10000);
  if (error || !data) return null;
  return {
    today,
    sales: data.map((row) => ({
      recipeId: String(row.recipe_id),
      saleDate: String(row.sale_date),
      portions: Number(row.portions) || 0,
      price: Number(row.price) || 0,
      createdAt: String(row.created_at),
    })),
  };
}
