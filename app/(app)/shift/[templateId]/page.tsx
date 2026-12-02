import { notFound } from "next/navigation";
import { DeleteTemplateButton } from "@/components/create/DeleteTemplateButton";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { ShiftChecklist } from "@/components/shift/ShiftChecklist";
import { getEntitlement } from "@/lib/billing/entitlements";
import { parseChecklistItems } from "@/lib/shift/parse-items";
import { runFromRow } from "@/lib/shift/run";
import { FREE_MAX_PARALLEL_TIMERS } from "@/lib/shift/constants";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { NewTemplateButton } from "@/components/shift/NewTemplateButton";
import { canSeeCosts } from "@/lib/auth/permissions";
import { getEntitlements, isUnlimited, minPlanFor } from "@/lib/plan/entitlements";
import { loadSchedule } from "@/lib/schedule/server";
import { loadShiftShortages } from "@/lib/shift/shortages";
import { belgradeHour, todayLead } from "@/lib/shift/template-cookie";
import { shiftCrew } from "@/lib/shift/today";
import { getPlan } from "@/lib/supabase/plan-server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

type ShiftPageProps = {
  params: Promise<{ templateId: string }>;
};

export default async function ShiftChecklistPage({ params }: ShiftPageProps) {
  const { templateId } = await params;
  const [supabase, user] = await Promise.all([createClient(), getServerUser()]);

  if (!user) {
    notFound();
  }

  const { data: template, error: templateError } = await supabase
    .from("checklist_templates")
    .select("id, name, venue_id, items")
    .eq("id", templateId)
    .maybeSingle();

  if (templateError && templateError.code !== "22P02") throw templateError;
  if (!template) {
    notFound();
  }

  const [entitlement, { data: activeRun, error: runError }, active, plan, templatesRes, schedule] = await Promise.all([
    getEntitlement(supabase, user.id).catch(() => null),
    supabase
      .from("checklist_runs")
      .select("id, venue_id, template_id, user_id, status, checked_item_ids, started_at, completed_at, created_at, updated_at")
      .eq("template_id", template.id)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    resolveActiveWorkspace(),
    getPlan(),
    supabase.from("checklist_templates").select("id, name").order("name"),
    loadSchedule().catch(() => null),
  ]);
  if (runError) throw runError;

  const isChef = active ? canSeeCosts(active.role) : true;
  const flags = getEntitlements(plan);
  const templates = (templatesRes.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "") }));
  const crew = schedule && getEntitlements(schedule.plan).scheduling
    ? shiftCrew(schedule, user.email ?? null, belgradeHour(new Date()))
    : null;
  const shortages = active ? await loadShiftShortages(supabase, active.workspaceId).catch(() => []) : [];

  const items = parseChecklistItems(template.items);

  let initialRun = null;
  const initialCheckedAt: Record<string, string> = {};
  if (activeRun) {
    const { data: itemRows, error: itemsError } = await supabase
      .from("shift_checklist_items")
      .select("item_id, checked, checked_at")
      .eq("run_id", activeRun.id);
    if (itemsError) throw itemsError;
    initialRun = runFromRow(activeRun, itemRows);
    for (const row of itemRows ?? []) {
      if (row.checked && row.checked_at) initialCheckedAt[String(row.item_id)] = String(row.checked_at);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <OfflineCacheSeeder
        templateDetail={{
          id: template.id,
          name: template.name,
          venue_id: template.venue_id,
          items,
        }}
        templates={[
          {
            id: template.id,
            name: template.name,
            venue_id: template.venue_id,
          },
        ]}
      />

      <ShiftChecklist
        templateId={template.id}
        templateName={template.name}
        venueId={template.venue_id}
        userId={user.id}
        timerLimit={entitlement ? entitlement.limits.timers : FREE_MAX_PARALLEL_TIMERS}
        items={items}
        initialRun={initialRun}
        initialCheckedAt={initialCheckedAt}
        templates={templates}
        todayLabel={todayLead(new Date())}
        isChef={isChef}
        canPrint={flags.prepListPdf}
        printPlan={minPlanFor("prepListPdf") ?? "starter"}
        templateLimit={!flags.prepListPdf && !isUnlimited(flags.maxShiftTemplates) ? { used: templates.length, max: flags.maxShiftTemplates } : null}
        myShift={crew?.myShift ?? null}
        crew={crew}
        shiftTimes={schedule?.shiftTimes ?? null}
        shortages={shortages}
        headerExtra={isChef ? <>
          <NewTemplateButton venueId={template.venue_id} currentCount={templates.length} variant="outline" />
          <DeleteTemplateButton templateId={template.id} templateName={template.name} />
        </> : null}
      />
    </div>
  );
}
