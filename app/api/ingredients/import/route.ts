import { applyImportPlan, loadImportContext, planFromTable, readImportFile } from "@/lib/ingredients/excel-import-server";
import { z } from "zod";
import { EXCEL_IMPORT_MAX_BYTES } from "@/lib/ingredients/excel-import";
import { uploadTooLarge } from "@/lib/security/body-size";
import { assertAppOrigin } from "@/lib/security/origin";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Sastojci import (§9.10, D10). multipart/form-data: `file` (.xlsx/.csv ≤5 MB),
 * `mode` = "preview" | "commit". Chef+; commit re-plans against the database.
 */
async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return json({ error: { code: "FORBIDDEN_ORIGIN", message: "Zahtev nije dozvoljen." } }, 403);
  }
  // + multipart overhead
  if (uploadTooLarge(request, EXCEL_IMPORT_MAX_BYTES + 64 * 1024)) {
    return json({ error: { code: "TOO_LARGE", message: "Fajl je veći od 5 MB." } }, 413);
  }
  const auth = await requireExportUser();
  if ("error" in auth) return json(auth, actionHttpStatus(auth.error));
  const active = await requireWorkspaceMember("chef", undefined, auth);
  if ("error" in active) return json(active, actionHttpStatus(active.error));

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: { code: "VALIDATION_ERROR", message: "Neispravan zahtev." } }, 400);
  }
  const file = form.get("file");
  const parsedMode = z.enum(["preview", "commit"]).safeParse(form.get("mode") ?? "preview");
  if (!parsedMode.success) return json({ error: { code: "VALIDATION_ERROR", message: "Neispravan režim uvoza." } }, 400);
  const mode = parsedMode.data;
  if (!(file instanceof File)) return json({ error: { code: "VALIDATION_ERROR", message: "Izaberi fajl." } }, 400);

  const table = await readImportFile(file);
  if ("error" in table) return json({ error: table.error }, table.error.status);
  const ctx = await loadImportContext(auth.supabase, active.workspaceId);
  if ("error" in ctx) return json({ error: ctx.error }, ctx.error.status);
  const plan = planFromTable(table, ctx);
  if ("error" in plan) return json({ error: plan.error }, plan.error.status);

  if (mode === "preview") {
    return json({ data: { rows: plan.rows.slice(0, 500), counts: plan.counts, newSuppliers: plan.newSuppliers, max: ctx.max } });
  }
  const result = await applyImportPlan(auth.supabase, ctx, plan);
  if ("error" in result) return json({ error: result.error }, result.error.status);
  return json({ data: { ...result, counts: plan.counts } });
}

export const POST = withApiErrors(handlePOST);
