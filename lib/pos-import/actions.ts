"use server";

import {
  actionData,
  actionError,
  parseActionInput,
  requireActionUser,
  type ActionResult,
  internalError,
} from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import {
  applyPosImportSchema,
  listPosImportsSchema,
  listPosMappingsSchema,
  undoPosImportSchema,
} from "./schemas";

function mapRpcError(error: {
  message?: string;
  code?: string;
}): ActionResult<never> {
  const message = error.message ?? "Request failed.";
  if (
    error.code === "42501" ||
    message.toLowerCase().includes("access denied")
  ) {
    return actionError("FORBIDDEN", "Nemaš dozvolu za ovu radnju.");
  }
  if (message.includes("UPGRADE_REQUIRED")) {
    return actionError(
      "UPGRADE_REQUIRED",
      "Uvoz iz kase zahteva Pro paket.",
    );
  }
  if (message.includes("DUPLICATE_IMPORT")) {
    return actionError(
      "VALIDATION_ERROR",
      "Ovaj fajl je već uvezen. Izvezi novi izveštaj ili izaberi drugi fajl.",
    );
  }
  if (
    message.includes("INVALID_") ||
    message.includes("RECIPE_") ||
    message.includes("VENUE_") ||
    message.includes("IMPORT_") ||
    message.includes("SALE_DATE") ||
    message.includes("LEVEL_") ||
    error.code === "22023" ||
    error.code === "P0001" ||
    error.code === "P0002"
  ) {
    return actionError("VALIDATION_ERROR", message);
  }
  return internalError("pos-import/actions", error);
}

export type PosImportApplyResult = {
  importId: string;
  saleId: string;
  lineCount: number;
  portionCount: number;
};

export type PosImportListItem = {
  id: string;
  saleId: string;
  saleDate: string;
  fileName: string;
  fileSha256: string;
  status: "applied" | "undone";
  lineCount: number;
  portionCount: number;
  createdAt: string;
  undoneAt: string | null;
};

export type PosItemMapping = {
  id: string;
  posName: string;
  posNameNorm: string;
  action: "recipe" | "skip";
  recipeId: string | null;
};

export async function applyPosImport(
  input: unknown,
): Promise<ActionResult<PosImportApplyResult>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(applyPosImportSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember(
    // Redesign §5.2: POS import is šef-only (matches carry recipe data).
    "chef",
    parsed.data.workspaceId,
    auth,
  );
  if ("error" in member) return member;

  const { data: hasFeature, error: featureError } = await member.supabase.rpc(
    "workspace_has_feature",
    {
      p_workspace_id: member.workspaceId,
      p_feature: "pos_import",
    },
  );
  if (featureError) return mapRpcError(featureError);
  if (!hasFeature) {
    return actionError(
      "UPGRADE_REQUIRED",
      "Uvoz iz kase zahteva Pro paket.",
    );
  }

  // Confirm venue belongs to this workspace (never trust client alone).
  const { data: venue, error: venueError } = await member.supabase
    .from("venues")
    .select("id, workspace_id")
    .eq("id", parsed.data.venueId)
    .eq("workspace_id", member.workspaceId)
    .maybeSingle();
  if (venueError) {
    return actionError("INTERNAL_ERROR", "Lokacija nije dostupna.");
  }
  if (!venue) {
    return actionError("FORBIDDEN", "Nemaš pristup ovoj lokaciji.");
  }

  const remember = parsed.data.remember.map((row) => ({
    pos_name: row.posName,
    action: row.action,
    recipe_id: row.recipeId,
  }));

  const lines = parsed.data.lines.map((row) => ({
    pos_name: row.posName,
    recipe_id: row.recipeId,
    portions: row.portions,
  }));

  const { data, error } = await member.supabase.rpc("apply_pos_import", {
    p_venue_id: parsed.data.venueId,
    p_sale_date: parsed.data.saleDate,
    p_file_name: parsed.data.fileName,
    p_file_sha256: parsed.data.fileSha256,
    p_lines: lines,
    p_remember: remember,
  });

  if (error) return mapRpcError(error);

  const row = (data ?? {}) as Record<string, unknown>;
  return actionData({
    importId: String(row.import_id ?? ""),
    saleId: String(row.sale_id ?? ""),
    lineCount: Number(row.line_count) || 0,
    portionCount: Number(row.portion_count) || 0,
  });
}

export async function undoPosImport(
  input: unknown,
): Promise<ActionResult<{ importId: string; saleId: string; status: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(undoPosImportSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember(
    // Redesign §5.2: POS import is šef-only (matches carry recipe data).
    "chef",
    parsed.data.workspaceId,
    auth,
  );
  if ("error" in member) return member;

  let importId = parsed.data.importId ?? null;

  if (!importId && parsed.data.saleId) {
    const { data: found, error: findError } = await member.supabase
      .from("pos_imports")
      .select("id")
      .eq("sale_id", parsed.data.saleId)
      .maybeSingle();
    if (findError) return mapRpcError(findError);
    importId = found?.id ? String(found.id) : null;
  }

  if (!importId) {
    return actionError("NOT_FOUND", "Uvoz nije pronađen.");
  }

  const { data, error } = await member.supabase.rpc("undo_pos_import", {
    p_import_id: importId,
  });
  if (error) return mapRpcError(error);

  const row = (data ?? {}) as Record<string, unknown>;
  return actionData({
    importId: String(row.import_id ?? importId),
    saleId: String(row.sale_id ?? ""),
    status: String(row.status ?? "undone"),
  });
}

export async function listPosImports(
  input: unknown,
): Promise<ActionResult<PosImportListItem[]>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(listPosImportsSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember(
    // Redesign §5.2: POS import is šef-only (matches carry recipe data).
    "chef",
    parsed.data.workspaceId,
    auth,
  );
  if ("error" in member) return member;

  let query = member.supabase
    .from("pos_imports")
    .select(
      "id, sale_id, sale_date, file_name, file_sha256, status, line_count, portion_count, created_at, undone_at",
    )
    .eq("workspace_id", member.workspaceId)
    .order("created_at", { ascending: false })
    .limit(parsed.data.limit);

  if (parsed.data.venueId) {
    query = query.eq("venue_id", parsed.data.venueId);
  }

  const { data, error } = await query;
  if (error) return mapRpcError(error);

  return actionData(
    (data ?? []).map((row) => ({
      id: String(row.id),
      saleId: String(row.sale_id),
      saleDate: String(row.sale_date),
      fileName: String(row.file_name),
      fileSha256: String(row.file_sha256),
      status: row.status === "undone" ? "undone" : "applied",
      lineCount: Number(row.line_count) || 0,
      portionCount: Number(row.portion_count) || 0,
      createdAt: String(row.created_at),
      undoneAt: row.undone_at ? String(row.undone_at) : null,
    })),
  );
}

export async function listPosMappings(
  input: unknown,
): Promise<ActionResult<PosItemMapping[]>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(listPosMappingsSchema, input);
  if ("error" in parsed) return parsed;

  const member = await requireWorkspaceMember(
    // Redesign §5.2: POS import is šef-only (matches carry recipe data).
    "chef",
    parsed.data.workspaceId,
    auth,
  );
  if ("error" in member) return member;

  const { data, error } = await member.supabase
    .from("pos_item_mappings")
    .select("id, pos_name, pos_name_norm, action, recipe_id")
    .eq("venue_id", parsed.data.venueId)
    .eq("workspace_id", member.workspaceId)
    .order("pos_name", { ascending: true })
    .limit(500);

  if (error) return mapRpcError(error);

  return actionData(
    (data ?? []).map((row) => ({
      id: String(row.id),
      posName: String(row.pos_name),
      posNameNorm: String(row.pos_name_norm),
      action: row.action === "skip" ? "skip" : "recipe",
      recipeId: row.recipe_id ? String(row.recipe_id) : null,
    })),
  );
}
