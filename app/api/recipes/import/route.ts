import { z } from "zod";
import { readImportFile } from "@/lib/ingredients/excel-import-server";
import { EXCEL_IMPORT_MAX_BYTES } from "@/lib/ingredients/excel-import";
import { applyRecipeImportPlan, loadRecipeImportContext, planRecipesFromTable } from "@/lib/recipes/excel-import-server";
import { uploadTooLarge } from "@/lib/security/body-size";
import { assertAppOrigin } from "@/lib/security/origin";
import { actionHttpStatus, requireApiUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Recepti import (§9.10). multipart/form-data: `file` (.xlsx/.csv ≤5 MB),
 * `mode` = "preview" | "commit". Chef+; commit re-plans against the database.
 */
async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return json({ error: { code: "FORBIDDEN_ORIGIN", message: "Zahtev nije dozvoljen." } }, 403);
  }
  if (uploadTooLarge(request, EXCEL_IMPORT_MAX_BYTES + 64 * 1024)) {
    return json({ error: { code: "TOO_LARGE", message: "Fajl je veći od 5 MB." } }, 413);
  }
  const auth = await requireApiUser();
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
  if (!(file instanceof File)) return json({ error: { code: "VALIDATION_ERROR", message: "Izaberi fajl." } }, 400);

  const table = await readImportFile(file);
  if ("error" in table) return json({ error: table.error }, table.error.status);
  const ctx = await loadRecipeImportContext(auth.supabase, active.workspaceId);
  if ("error" in ctx) return json({ error: ctx.error }, ctx.error.status);
  const plan = planRecipesFromTable(table, ctx);
  if ("error" in plan) return json({ error: plan.error }, plan.error.status);

  if (parsedMode.data === "preview") {
    return json({ data: { recipes: plan.recipes.slice(0, 300), counts: plan.counts, lineErrors: plan.lineErrors } });
  }
  const result = await applyRecipeImportPlan(auth.supabase, ctx, plan);
  if ("error" in result) return json({ error: result.error }, result.error.status);
  return json({ data: { ...result, counts: plan.counts } });
}

export const POST = withApiErrors(handlePOST);
