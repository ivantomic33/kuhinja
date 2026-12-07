import { CalendarDays } from "lucide-react";
import { LockPanel } from "@/components/plan/PremiumLock";
import { MyShiftsEmpty } from "@/components/schedule/MyShiftsEmpty";
import { ScheduleHero, SchedulePage as ScheduleShell } from "@/components/schedule/ScheduleHero";
import { ScheduleWorkspace } from "@/components/schedule/ScheduleWorkspace";
import "@/components/schedule/schedule-workspace.css";
import { EmptyState } from "@/components/ui/EmptyState";
import { StateLink } from "@/components/ui/RouteStates";
import { canSeeCosts } from "@/lib/auth/permissions";
import { schedulePageSr as P } from "@/lib/i18n/people-pages";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, minPlanFor } from "@/lib/plan/entitlements";
import { addDays } from "@/lib/schedule/math";
import { loadSchedule } from "@/lib/schedule/server";
import { createClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/supabase/plan-server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

type SchedulePageProps = { searchParams: Promise<{ lokal?: string; nedelja?: string }> };
const copy = sr.listStates.schedule;

/** Grey, non-interactive grid preview for the Free lock-panel (neutral placeholder rows). */
function LockedPreview() {
  const days = ["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"];
  const rows = [["J", "J", "", "P", "P", "", "J"], ["P", "", "J", "J", "", "P", "P"], ["", "P", "P", "", "J", "J", ""]];
  return (
    <div className="r-lock-preview" aria-hidden="true">
      <div className="r-lock-row r-lock-head"><span />{days.map((d) => <span key={d}>{d}</span>)}</div>
      {rows.map((row, i) => (
        <div className="r-lock-row" key={i}>
          <span className="r-lock-name" />
          {row.map((code, j) => <span key={j} className={code ? `r-lock-cell t-${code.toLowerCase()}` : "r-lock-cell"}>{code}</span>)}
        </div>
      ))}
    </div>
  );
}

/** Raspored (§9.6): šef grid; kuvar "Moje smene" (schedule_load employee mode). */
export default async function SchedulePage({ searchParams }: SchedulePageProps) {
  const { lokal, nedelja } = await searchParams;
  // Independent reads run together; a schedule error only matters for chefs.
  const [active, loaded, plan] = await Promise.all([
    resolveActiveWorkspace(),
    loadSchedule(lokal, nedelja).then((data) => ({ data }), (error: unknown) => ({ error })),
    getPlan(),
  ]);
  const isChef = active ? canSeeCosts(active.role) : true;
  if ("error" in loaded && isChef) throw loaded.error;
  const data = "data" in loaded ? loaded.data : null; // cook not linked / plan without employee view

  if (!isChef) {
    if (data?.mode === "employee") return <ScheduleWorkspace key={data.venue.id} data={data} />;
    return <MyShiftsEmpty />;
  }

  // Billing plan (getPlan above), same source as the sidebar lock chips; schedule_load's plan reads the legacy profiles.plan.
  if (!getEntitlements(plan).scheduling) {
    return (
      <ScheduleShell>
        <ScheduleHero title={P.title} lead={P.emptyLead} />
        <LockPanel
          title={P.lockTitle}
          text={P.lockText}
          bullets={[...P.lockBullets]}
          unlockPlan={minPlanFor("scheduling") ?? "pro"}
          preview={<LockedPreview />}
        />
      </ScheduleShell>
    );
  }
  if (!data) {
    return (
      <ScheduleShell>
        <ScheduleHero title={P.title} lead={P.emptyLead} />
        <EmptyState icon={<CalendarDays />} title={copy.noVenue}
          action={<StateLink href="/dashboard">{sr.pwa.openDashboard}</StateLink>} />
      </ScheduleShell>
    );
  }

  // "Rad u prometu" (Pro+): sales of this week (recipe_sales, not undone) for the active workspace.
  let weekSales: number | null = null;
  if (getEntitlements(plan).scheduleInsights && active && data.mode === "owner") {
    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from("recipe_sales")
      .select("portions, price")
      .eq("workspace_id", active.workspaceId)
      .eq("undone", false)
      .gte("sale_date", data.monday)
      .lte("sale_date", addDays(data.monday, 6))
      .limit(20000);
    if (!error) {
      weekSales = (rows ?? []).reduce(
        (sum, row) => sum + (Number(row.portions) || 0) * (Number(row.price) || 0),
        0,
      );
    }
  }
  return <ScheduleWorkspace key={data.venue.id} data={data} weekSales={weekSales} />;
}
