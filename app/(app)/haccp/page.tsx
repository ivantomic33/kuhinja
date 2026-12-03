import { TriangleAlert } from "lucide-react";
import { HaccpWorkspace, type HaccpListEntry } from "@/components/haccp/HaccpWorkspace";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { belgradeLocalToIso } from "@/lib/admin/format";
import { getEntitlements, minPlanFor } from "@/lib/plan/entitlements";
import { createClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/supabase/plan-server";
import { belgradeMonthBounds } from "@/lib/waste/period";
import { requirePageRole } from "@/lib/workspace/server";

const TITLE = "Bezbednost hrane";
const LEAD = "Temperature i čišćenje";

export default async function HaccpPage() {
  const [workspace, plan] = await Promise.all([requirePageRole("cook"), getPlan()]);

  if (!getEntitlements(plan).haccp) {
    return (
      <div className="grid gap-5">
        <PageHeader title={TITLE} lead={[LEAD]} />
        <LockPanel
          title="Evidencija za sanitarnu inspekciju"
          text="Merenja temperature i čišćenje upisuješ za 10 sekundi, a TreuPlate pazi na granice i od svega pravi PDF spreman za inspekciju."
          bullets={[
            "Upozorenje kad je temperatura van granice",
            "Korektivna mera uz svako odstupanje",
            "HACCP plan i dnevnici u jednom PDF-u",
          ]}
          unlockPlan={minPlanFor("haccp") ?? "pro"}
          preview={<LockGhostTable columns={["Vreme", "Kontrolna tačka", "Temperatura", "Potpis"]} />}
        />
      </div>
    );
  }

  const bounds = belgradeMonthBounds();
  let entries: HaccpListEntry[] = [];

  if (workspace) {
    const supabase = await createClient();
    // shortcut: list and summary counts use the newest 200 rows of the month; add a count query if kitchens exceed that.
    const { data, error } = await supabase
      .from("haccp_entries")
      .select("id, kind, point_type, point, temperature_c, corrective_action, note, created_by_name, created_at")
      .eq("workspace_id", workspace.workspaceId)
      .gte("created_at", belgradeLocalToIso(`${bounds.from}T00:00`)!)
      .order("created_at", { ascending: false })
      .limit(200);
    // Show the failure instead of an empty log that looks like "no entries" (and saves that would all fail).
    if (error) {
      console.warn("[haccp-list]", error.code, error.message);
      const missingTable = error.code === "PGRST205" || error.code === "42P01";
      return (
        <div className="grid gap-6">
          <PageHeader title={TITLE} description={LEAD} />
          <EmptyState
            icon={<TriangleAlert />}
            title={missingTable ? "Evidencija još nije aktivirana" : "Dnevnik nije učitan"}
            description={
              missingTable
                ? "Tabela haccp_entries ne postoji u bazi. Pokreni migraciju 20270110120000_haccp_log.sql u Supabase SQL Editoru, pa osveži stranicu."
                : "Osveži stranicu za par sekundi. Ako se ponavlja, javi podršci."
            }
          />
        </div>
      );
    }
    entries = (data ?? []).map((row) => ({
      id: String(row.id),
      kind: row.kind === "cleaning" ? "cleaning" : "temperature",
      pointType: row.point_type ?? null,
      point: String(row.point ?? ""),
      temperatureC: row.temperature_c == null ? null : Number(row.temperature_c),
      correctiveAction: row.corrective_action ?? null,
      note: row.note ?? null,
      createdByName: String(row.created_by_name ?? ""),
      createdAt: String(row.created_at),
    }));
  }

  return (
    <HaccpWorkspace
      workspaceId={workspace?.workspaceId ?? null}
      workspaceName={workspace?.name ?? "TreuPlate"}
      from={bounds.from}
      to={bounds.to}
      entries={entries}
    />
  );
}
