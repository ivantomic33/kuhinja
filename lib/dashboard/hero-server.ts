import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/schedule/math";
import { belgradeDateString } from "@/lib/waste/period";
import type { HeroSale } from "./hero";

export type HeroSales = { today: string; sales: HeroSale[] } | null;

/**
 * Last 31 Belgrade days of non-undone `recipe_sales` for the venue (hero day,
 * 7-day kv, 7/30-day chart). Newest first so a row cap never drops the hero day.
 */
export async function loadHeroSales(supabase: SupabaseClient, venueId: string | null, now = new Date()): Promise<HeroSales> {
  if (!venueId) return null;
  const today = belgradeDateString(now);
  const { data, error } = await supabase
    .from("recipe_sales")
    .select("recipe_id, sale_date, portions, price, created_at")
    .eq("venue_id", venueId)
    .eq("undone", false)
    .gte("sale_date", addDays(today, -30))
    .lte("sale_date", today)
    .order("sale_date", { ascending: false })
    .limit(5000);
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
