import type { SupabaseClient } from "@supabase/supabase-js";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { getEntitlements, isUnlimited, type PlanId } from "@/lib/plan/entitlements";

export type PlanUsageRow = { key: string; label: string; used: number | null; max: number };

const copy = settingsPagesSr.usage;

async function headCount(
  supabase: SupabaseClient,
  table: string,
  venueId: string | null,
): Promise<number | null> {
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (venueId && table !== "recipes" && table !== "ingredients") query = query.eq("venue_id", venueId);
  const { count, error } = await query;
  return error ? null : count ?? 0;
}

/**
 * Usage bars for Premium + Paket i naplata (§9.11). Limits come from
 * entitlements; a table is counted only when its limit is finite, so
 * unlimited plans make no extra queries ("{a} · bez limita" shows no count).
 */
export async function loadPlanUsage({
  supabase,
  plan,
  venueId,
  members,
}: {
  supabase: SupabaseClient;
  plan: PlanId;
  venueId: string | null;
  members: { used: number; max: number } | null;
}): Promise<PlanUsageRow[]> {
  const flags = getEntitlements(plan);
  const specs = [
    { key: "recipes", label: copy.recipes, table: "recipes", max: flags.maxRecipes },
    { key: "ingredients", label: copy.ingredients, table: "ingredients", max: flags.maxIngredients },
    { key: "stock", label: copy.stock, table: "stock_levels", max: flags.maxStockItems },
    { key: "templates", label: copy.templates, table: "checklist_templates", max: flags.maxShiftTemplates },
  ];
  const counted: PlanUsageRow[] = await Promise.all(
    specs.map(async (spec) => ({
      key: spec.key,
      label: spec.label,
      max: spec.max,
      used: isUnlimited(spec.max) ? null : await headCount(supabase, spec.table, venueId),
    })),
  );
  if (members) counted.push({ key: "members", label: copy.members, used: members.used, max: members.max });
  return counted;
}

export function usageValue(row: PlanUsageRow): string {
  if (isUnlimited(row.max)) return row.used === null ? copy.unlimited : `${row.used} · ${copy.unlimited}`;
  return `${row.used ?? 0} / ${row.max}`;
}
