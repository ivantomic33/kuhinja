import { belgradeLocalToIso } from "@/lib/admin/format";
import { buildHaccpPdf, type HaccpPdfEntry } from "@/lib/haccp/export-pdf";
import { wasteReportPeriodSchema } from "@/lib/waste/schemas";
import { requireActionUser } from "@/lib/server/action";
import { getEntitlements } from "@/lib/plan/entitlements";
import { readUserPlan } from "@/lib/supabase/plan-server";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// shortcut: one query capped at 5000 rows (~1 year of 2 fridges × 2/day + cleaning); paginate if venues outgrow it.
const MAX_ROWS = 5000;

export async function GET(request: Request) {
  const auth = await requireActionUser();
  if ("error" in auth) return Response.json(auth, { status: 401 });

  const url = new URL(request.url);
  const parsed = wasteReportPeriodSchema.safeParse({
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    workspaceId: url.searchParams.get("workspaceId"),
  });
  if (!parsed.success) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid query." } },
      { status: 400 },
    );
  }

  const member = await requireWorkspaceMember("cook", parsed.data.workspaceId, auth);
  if ("error" in member) {
    return Response.json(member, { status: member.error.code === "UNAUTHORIZED" ? 401 : 403 });
  }
  const { plan } = await readUserPlan(member.supabase, member.user.id);
  if (!getEntitlements(plan).haccp) {
    return Response.json(
      { error: { code: "UPGRADE_REQUIRED", message: "PDF za inspekciju je dostupan od Pro paketa." } },
      { status: 402 },
    );
  }

  // Belgrade calendar days → UTC instants; the end is midnight of the day after `to`.
  const dayAfter = new Date(`${parsed.data.to}T00:00:00Z`);
  dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
  const fromIso = belgradeLocalToIso(`${parsed.data.from}T00:00`)!;
  const toIso = belgradeLocalToIso(`${dayAfter.toISOString().slice(0, 10)}T00:00`)!;

  const { data, error } = await member.supabase
    .from("haccp_entries")
    .select("kind, point_type, point, temperature_c, corrective_action, note, created_by_name, created_at")
    .eq("workspace_id", member.workspaceId)
    .gte("created_at", fromIso)
    .lt("created_at", toIso)
    .order("created_at", { ascending: true })
    .limit(MAX_ROWS);

  if (error) {
    console.error("[haccp-export]", error.code, error.message);
    return Response.json({ error: { code: "INTERNAL_ERROR", message: "Internal error." } }, { status: 500 });
  }

  const entries: HaccpPdfEntry[] = (data ?? []).map((row) => ({
    kind: row.kind === "cleaning" ? "cleaning" : "temperature",
    pointType: row.point_type ?? null,
    point: String(row.point ?? ""),
    temperatureC: row.temperature_c == null ? null : Number(row.temperature_c),
    correctiveAction: row.corrective_action ?? null,
    note: row.note ?? null,
    createdByName: String(row.created_by_name ?? ""),
    createdAt: String(row.created_at),
  }));

  const bytes = await buildHaccpPdf({
    workspaceName: member.name,
    from: parsed.data.from,
    to: parsed.data.to,
    generatedAt: new Date(),
    entries,
  });

  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="haccp-${parsed.data.from}_${parsed.data.to}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
