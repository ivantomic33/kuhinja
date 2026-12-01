import "server-only";
import { parseCsv } from "@/lib/pos-import/csv";
import { parseXlsx } from "@/lib/pos-import/xlsx";
import { getEntitlements, isUnlimited } from "@/lib/plan/entitlements";
import type { createClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/supabase/plan-server";
import { loadActiveVenueId } from "@/lib/trebovanje/load";
import {
  EXCEL_IMPORT_MAX_BYTES,
  planIngredientImport,
  sniffImportKind,
  type ImportPlan,
} from "./excel-import";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type ImportError = { code: string; message: string; status: number };

const err = (code: string, message: string, status = 400): { error: ImportError } => ({ error: { code, message, status } });

/** Read the upload (≤5 MB, .xlsx/.csv by extension + magic bytes) into a string table. */
export async function readImportFile(file: File): Promise<{ headers: string[]; records: string[][] } | { error: ImportError }> {
  if (file.size > EXCEL_IMPORT_MAX_BYTES) return err("TOO_LARGE", "Fajl je veći od 5 MB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImportKind(file.name, bytes);
  if (!kind) return err("UNSUPPORTED", "Podržani su samo XLSX i CSV fajlovi.");
  try {
    if (kind === "csv") {
      const table = parseCsv(new TextDecoder("utf-8").decode(bytes));
      return { headers: table.headers, records: table.records };
    }
    const table = await parseXlsx(bytes, file.name);
    return { headers: table.headers, records: table.records };
  } catch {
    return err("UNREADABLE", "Fajl ne može da se pročita.");
  }
}

export type ImportContext = {
  venueId: string;
  workspaceId: string;
  existing: Array<{ id: string; name: string; unit: string; price: number }>;
  suppliers: Array<{ id: string; name: string }>;
  remaining: number;
  max: number;
};

/** Current ingredients/suppliers (RLS-scoped) and the remaining `maxIngredients` slots. */
export async function loadImportContext(supabase: ServerClient, workspaceId: string): Promise<ImportContext | { error: ImportError }> {
  const venueId = await loadActiveVenueId(supabase, workspaceId);
  if (!venueId) return err("NO_VENUE", "Nema lokala za uvoz.", 404);
  const [ingredientsRes, suppliersRes, plan] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit, price").eq("workspace_id" as "id", workspaceId).limit(5000),
    supabase.from("suppliers").select("id, name").eq("workspace_id", workspaceId).limit(1000),
    getPlan(),
  ]);
  if (ingredientsRes.error || suppliersRes.error) return err("INTERNAL_ERROR", "Podaci nisu učitani.", 500);
  const existing = (ingredientsRes.data ?? []).map((row) => ({
    id: String(row.id), name: String(row.name ?? ""), unit: String(row.unit ?? ""), price: Number(row.price) || 0,
  }));
  const max = getEntitlements(plan).maxIngredients;
  const remaining = isUnlimited(max) ? Number.POSITIVE_INFINITY : Math.max(0, max - existing.length);
  return {
    venueId,
    workspaceId,
    existing,
    suppliers: (suppliersRes.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "") })),
    remaining,
    max: isUnlimited(max) ? -1 : max,
  };
}

export function planFromTable(table: { headers: string[]; records: string[][] }, ctx: ImportContext): ImportPlan | { error: ImportError } {
  const plan = planIngredientImport({
    headers: table.headers,
    records: table.records,
    existing: ctx.existing,
    suppliers: ctx.suppliers.map((s) => s.name),
    remaining: ctx.remaining,
  });
  if ("error" in plan) {
    if (plan.error === "NO_COLUMNS") return err("NO_COLUMNS", "Nedostaju kolone Naziv, JM i Cena. Preuzmi šablon.");
    if (plan.error === "TOO_MANY_ROWS") return err("TOO_MANY_ROWS", "Najviše 2000 redova po uvozu.");
    return err("NO_ROWS", "Tabela nema redova sa podacima.");
  }
  return plan;
}

/**
 * Write the plan: create missing suppliers by name, insert new ingredients,
 * update the price of existing ones (the ingredients price trigger writes
 * price history). Nothing is deleted. Re-running the same file is a no-op.
 */
export async function applyImportPlan(supabase: ServerClient, ctx: ImportContext, plan: ImportPlan): Promise<{ created: number; updated: number; skipped: number } | { error: ImportError }> {
  const supplierIds = new Map(ctx.suppliers.map((s) => [s.name.trim().toLocaleLowerCase("sr-Latn"), s.id]));
  for (const name of plan.newSuppliers) {
    const { data, error } = await supabase
      .from("suppliers")
      .insert({ workspace_id: ctx.workspaceId, name } as never)
      .select("id, name")
      .single();
    if (error || !data) return err("INTERNAL_ERROR", "Dobavljač nije sačuvan.", 500);
    supplierIds.set(name.trim().toLocaleLowerCase("sr-Latn"), String((data as { id: string }).id));
  }

  const toInsert = plan.rows
    .filter((row) => row.status === "novo" && row.price != null)
    .map((row) => ({
      venue_id: ctx.venueId,
      name: row.name,
      unit: row.unit,
      price: row.price as number,
      waste_percent: 0,
      ...(row.supplier ? { supplier_id: supplierIds.get(row.supplier.trim().toLocaleLowerCase("sr-Latn")) ?? null } : {}),
    }));
  let created = 0;
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const { error } = await supabase.from("ingredients").insert(chunk as never);
    if (error) return err(error.code === "23505" ? "CONFLICT" : "INTERNAL_ERROR", "Sastojci nisu sačuvani.", 500);
    created += chunk.length;
  }

  let updated = 0;
  for (const row of plan.rows) {
    if (row.status !== "azurira" || !row.existingId || row.price == null) continue;
    const { error } = await supabase.from("ingredients").update({ price: row.price }).eq("id", row.existingId);
    if (error) return err("INTERNAL_ERROR", "Cena nije ažurirana.", 500);
    updated += 1;
  }
  return { created, updated, skipped: plan.counts.limit + plan.counts.greska };
}
