import type { SupabaseClient } from "@supabase/supabase-js";
import { getEntitlements } from "@/lib/plan/entitlements";
import { loadSchedule } from "@/lib/schedule/server";
import { parseCheckedItemIds, parseChecklistItems } from "@/lib/shift/parse-items";
import { tablaCrew, tablaGap, type TablaRun, type TablaToday } from "./today";

async function loadMyRun(supabase: SupabaseClient, userId: string | null): Promise<TablaRun | null> {
  if (!userId) return null;
  const { data: run } = await supabase
    .from("checklist_runs")
    .select("template_id, checked_item_ids")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!run?.template_id) return null;
  const { data: template } = await supabase
    .from("checklist_templates")
    .select("id, name, items")
    .eq("id", run.template_id)
    .maybeSingle();
  if (!template) return null;
  const items = parseChecklistItems(template.items);
  const checked = new Set(parseCheckedItemIds(run.checked_item_ids));
  return {
    templateId: String(template.id),
    name: String(template.name ?? ""),
    done: items.filter((item) => checked.has(item.id)).length,
    total: items.length,
  };
}

/** Tabla "Smene danas": today's crew from schedule_load (Starter+) and the caller's active checklist run. */
export async function loadTablaToday(supabase: SupabaseClient, userId: string | null): Promise<TablaToday> {
  const [schedule, run] = await Promise.all([
    loadSchedule().catch(() => null),
    loadMyRun(supabase, userId).catch(() => null),
  ]);
  const scheduled = schedule && getEntitlements(schedule.plan).scheduling ? schedule : null;
  return { crew: tablaCrew(scheduled), run, gap: tablaGap(scheduled) };
}
