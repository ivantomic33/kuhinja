import { belgradeLocalToIso } from "@/lib/admin/format";
import { buildHaccpPdf, type HaccpPdfEntry } from "@/lib/haccp/export-pdf";
import { wasteReportPeriodSchema } from "@/lib/waste/schemas";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Refuse oversized reports instead of silently dropping inspection records.
const MAX_ROWS = 5000;

async function handleGET(request: Request) {
  const auth = await requireExportUser();
  if ("error" in auth) return Response.json(auth, { status: actionHttpStatus(auth.error) });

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
    return Response.json(member, { status: actionHttpStatus(member.error) });
  }
  const { data: hasHaccp, error: featureError } = await member.supabase.rpc("workspace_has_feature", {
    p_workspace_id: member.workspaceId,
    p_feature: "haccp",
  });
  if (featureError) throw new Error("Workspace entitlement lookup failed", { cause: featureError });
  if (!hasHaccp) {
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

  const page = (offset: number, countRows = false) => member.supabase
    .from("haccp_entries")
    .select("kind, point_type, point, temperature_c, corrective_action, note, created_by_name, created_at", countRows ? { count: "exact" } : undefined)
    .eq("workspace_id", member.workspaceId)
    .gte("created_at", fromIso)
    .lt("created_at", toIso)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(offset, offset + 999);

  const { data, error, count } = await page(0, true);

  if (error) {
    console.error("[haccp-export]", error.code, error.message);
    return Response.json({ error: { code: "INTERNAL_ERROR", message: "Internal error." } }, { status: 500 });
  }

  if ((count ?? 0) > MAX_ROWS) {
    return Response.json({ error: { code: "VALIDATION_ERROR", message: "Izaberi kraći period za kompletan izveštaj." } }, { status: 400 });
  }

  const rows = [...(data ?? [])];
  // Count is known (≤ MAX_ROWS), so fetch the remaining pages in parallel; order is kept by offset.
  const step = rows.length; // first page size = effective server row cap
  const offsets: number[] = [];
  for (let offset = step; step > 0 && offset < (count ?? 0); offset += step) offsets.push(offset);
  for (const next of await Promise.all(offsets.map((offset) => page(offset)))) {
    if (next.error || !next.data?.length) throw new Error("HACCP report page unavailable");
    rows.push(...next.data);
  }

  const entries: HaccpPdfEntry[] = rows.map((row) => ({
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

export const GET = withApiErrors(handleGET);
