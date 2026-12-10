import { TriangleAlert } from "lucide-react";
import { HaccpHero, HaccpPage as HaccpShell, HaccpWorkspace, type HaccpListEntry } from "@/components/haccp/HaccpWorkspace";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { EmptyState } from "@/components/ui/EmptyState";
import { belgradeLocalToIso } from "@/lib/admin/format";
import { getEntitlements, minPlanFor } from "@/lib/plan/entitlements";
import { createClient } from "@/lib/supabase/server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { belgradeMonthBounds } from "@/lib/waste/period";
import { requirePageRole } from "@/lib/workspace/server";

const LEAD = "Temperature i čišćenje";

export default async function HaccpPage() {
  const [workspace, supabase] = await Promise.all([requirePageRole("cook"), createClient()]);
  const plan = workspace ? await readWorkspacePlan(supabase, workspace.workspaceId) : "free";

  if (!getEntitlements(plan).haccp) {
    return (
      <HaccpShell>
        <HaccpHero lead={LEAD} />
        <LockPanel
          title="Evidencija za sanitarnu inspekciju"
          text="Merenja temperature i čišćenje upisuješ za 10 sekundi, a Foodrino pazi na granice i od svega pravi PDF spreman za inspekciju."
          bullets={[
            "Upozorenje kad je temperatura van granice",
            "Korektivna mera uz svako odstupanje",
            "HACCP plan i dnevnici u jednom PDF-u",
          ]}
          unlockPlan={minPlanFor("haccp") ?? "pro"}
          preview={<LockGhostTable columns={["Vreme", "Kontrolna tačka", "Temperatura", "Potpis"]} />}
        />
      </HaccpShell>
    );
  }

  const bounds = belgradeMonthBounds();
  let entries: HaccpListEntry[] = [];

  if (workspace) {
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
        <HaccpShell>
          <HaccpHero lead={LEAD} />
          <EmptyState
            icon={<TriangleAlert />}
            title={missingTable ? "Evidencija još nije aktivirana" : "Dnevnik nije učitan"}
            description={
              missingTable
                ? "Tabela haccp_entries ne postoji u bazi. Pokreni migraciju 20270110120000_haccp_log.sql u Supabase SQL Editoru, pa osveži stranicu."
                : "Osveži stranicu za par sekundi. Ako se ponavlja, javi podršci."
            }
          />
        </HaccpShell>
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
      workspaceName={workspace?.name ?? "Foodrino"}
      from={bounds.from}
      to={bounds.to}
      entries={entries}
    />
  );
}
