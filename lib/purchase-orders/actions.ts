"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasWorkspaceFeature } from "@/lib/billing/entitlements-server";
import {
  actionData,
  actionError,
  parseActionInput,
  requireActionUser,
  type ActionResult,
  internalError,
} from "@/lib/server/action";
import {
  adjustStockSchema,
  createPurchaseOrderDraftSchema,
  inventorySetSchema,
  markOrderSentSchema,
  receivePurchaseOrderSchema,
  supplierUpsertSchema,
  updateIngredientStockFieldsSchema,
  updatePurchaseOrderDraftItemsSchema,
} from "./schemas";
import { applyEditedQuantities, mergeOrderCandidates } from "./qty";
import { formatPurchaseOrderText, normalizePhoneForWa, waMeLink } from "./text";

const orderIdOnlySchema = z.object({ orderId: z.string().uuid() }).strict();

function mapRpcError(error: {
  message?: string;
  code?: string;
}): ActionResult<never> {
  const message = error.message ?? "Request failed.";
  if (error.code === "42501" || message.toLowerCase().includes("access denied")) {
    return actionError("FORBIDDEN", "Nemaš dozvolu za ovu radnju.");
  }
  if (message.includes("NEGATIVE_STOCK")) {
    return actionError("VALIDATION_ERROR", "Zaliha ne sme biti negativna.");
  }
  if (message.includes("ORDER_ALREADY_RECEIVED") || message.includes("ITEM_ALREADY_RECEIVED")) {
    return actionError("VALIDATION_ERROR", "Narudžbina je već primljena.");
  }
  if (message.includes("ORDER_NOT_DRAFT")) {
    return actionError("VALIDATION_ERROR", "Narudžbina nije u statusu nacrt.");
  }
  if (message.includes("UPGRADE_REQUIRED")) {
    return actionError("UPGRADE_REQUIRED", "Ova funkcija zahteva viši paket.");
  }
  if (message.includes("REQUEST_NOT_PENDING") || message.includes("REQUEST_NOT_MATCHED")) {
    return actionError("VALIDATION_ERROR", "Izabrani zahtevi više nisu dostupni. Osveži listu.");
  }
  if (
    message.includes("INVALID_") ||
    message.includes("INGREDIENT_") ||
    message.includes("ORDER_") ||
    message.includes("ITEM_") ||
    error.code === "22023"
  ) {
    return actionError("VALIDATION_ERROR", message);
  }
  return internalError("purchase-orders/actions", error);
}

const DRAFT_SOURCE_PAGE_SIZE = 500;
const DRAFT_SOURCE_MAX_ROWS = 5000;

async function loadDraftSource<T>(
  page: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message?: string; code?: string } | null;
  }>,
): Promise<ActionResult<T[]>> {
  const rows: T[] = [];
  for (let from = 0; from <= DRAFT_SOURCE_MAX_ROWS; from += DRAFT_SOURCE_PAGE_SIZE) {
    const result = await page(from, from + DRAFT_SOURCE_PAGE_SIZE - 1);
    if (result.error) return internalError("purchase-orders/actions", result.error);
    rows.push(...(result.data ?? []));
    if (rows.length > DRAFT_SOURCE_MAX_ROWS) {
      return actionError("VALIDATION_ERROR", "Previše stavki. Izaberi sastojke za narudžbinu.");
    }
    if ((result.data?.length ?? 0) < DRAFT_SOURCE_PAGE_SIZE) return actionData(rows);
  }
  return actionData(rows);
}

type DraftIngredient = {
  id: string;
  name: string;
  unit: string;
  par_level: number | null;
  current_stock: number;
  pack_size: number | null;
  supplier_id: string | null;
};

async function requireChef(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  workspaceId: string,
): Promise<ActionResult<never> | null> {
  const { data: ok, error } = await supabase.rpc("is_member", {
    p_workspace_id: workspaceId,
    p_min_role: "chef",
  });
  if (error) return internalError("purchase-orders/actions", error);
  if (!ok) {
    return actionError(
      "FORBIDDEN",
      "Samo šef i iznad mogu da upravljaju narudžbinama.",
    );
  }
  return null;
}

export async function adjustStock(
  input: unknown,
): Promise<ActionResult<{ ingredientId: string; currentStock: number }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(adjustStockSchema, input);
  if ("error" in parsed) return parsed;

  const { data, error } = await auth.supabase.rpc("adjust_stock", {
    p_ingredient_id: parsed.data.ingredientId,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note,
    p_purchase_order_id: null,
    p_allow_negative: parsed.data.allowNegative,
  });

  if (error) return mapRpcError(error);

  const row = data as { id?: string; current_stock?: number } | null;
  return actionData({
    ingredientId: row?.id ?? parsed.data.ingredientId,
    currentStock: Number(row?.current_stock) || 0,
  });
}

/** Popis: set absolute stock via delta from current. */
export async function setStockByInventory(
  input: unknown,
): Promise<ActionResult<{ ingredientId: string; currentStock: number }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(inventorySetSchema, input);
  if ("error" in parsed) return parsed;

  const { data: ing, error: loadError } = await auth.supabase
    .from("ingredients")
    .select("id, current_stock, workspace_id")
    .eq("id", parsed.data.ingredientId)
    .maybeSingle();

  if (loadError) return internalError("purchase-orders/actions", loadError);
  if (!ing) return actionError("NOT_FOUND", "Sastojak nije pronađen.");

  const denied = await requireChef(auth.supabase, ing.workspace_id as string);
  if (denied) return denied;
  if (!await hasWorkspaceFeature(auth.supabase, ing.workspace_id, "stockInventory")) {
    return mapRpcError({ message: "UPGRADE_REQUIRED" });
  }

  const current = Number(ing.current_stock) || 0;
  const delta = parsed.data.counted - current;
  if (delta === 0) {
    return actionData({ ingredientId: ing.id as string, currentStock: current });
  }

  const { data, error } = await auth.supabase.rpc("adjust_stock", {
    p_ingredient_id: parsed.data.ingredientId,
    p_delta: delta,
    p_reason: "popis",
    p_note: parsed.data.note,
    p_purchase_order_id: null,
    p_allow_negative: false,
  });

  if (error) return mapRpcError(error);
  const row = data as { id?: string; current_stock?: number } | null;
  return actionData({
    ingredientId: row?.id ?? parsed.data.ingredientId,
    currentStock: Number(row?.current_stock) || 0,
  });
}

export async function updateIngredientStockFields(
  input: unknown,
): Promise<ActionResult<{ ingredientId: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(updateIngredientStockFieldsSchema, input);
  if ("error" in parsed) return parsed;

  const { data: ing, error: loadError } = await auth.supabase
    .from("ingredients")
    .select("id, workspace_id")
    .eq("id", parsed.data.ingredientId)
    .maybeSingle();

  if (loadError) return internalError("purchase-orders/actions", loadError);
  if (!ing) return actionError("NOT_FOUND", "Sastojak nije pronađen.");

  const denied = await requireChef(auth.supabase, ing.workspace_id as string);
  if (denied) return denied;

  const patch: Record<string, unknown> = {};
  if ("parLevel" in parsed.data) patch.par_level = parsed.data.parLevel ?? null;
  if ("packSize" in parsed.data) patch.pack_size = parsed.data.packSize ?? null;
  if ("supplierId" in parsed.data) patch.supplier_id = parsed.data.supplierId ?? null;

  if (Object.keys(patch).length === 0) {
    return actionData({ ingredientId: parsed.data.ingredientId });
  }

  const { error } = await auth.supabase
    .from("ingredients")
    .update(patch)
    .eq("id", parsed.data.ingredientId);

  if (error) return internalError("purchase-orders/actions", error);
  return actionData({ ingredientId: parsed.data.ingredientId });
}

export async function upsertSupplier(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(supplierUpsertSchema, input);
  if ("error" in parsed) return parsed;

  const denied = await requireChef(auth.supabase, parsed.data.workspaceId);
  if (denied) return denied;

  const row = {
    workspace_id: parsed.data.workspaceId,
    name: parsed.data.name,
    contact_email: parsed.data.contactEmail,
    contact_phone: parsed.data.contactPhone,
  };

  if (parsed.data.id) {
    const { data, error } = await auth.supabase
      .from("suppliers")
      .update(row)
      .eq("id", parsed.data.id)
      .eq("workspace_id", parsed.data.workspaceId)
      .select("id")
      .maybeSingle();
    if (error) return internalError("purchase-orders/actions", error);
    if (!data) return actionError("NOT_FOUND", "Dobavljač nije pronađen.");
    return actionData({ id: data.id as string });
  }

  const { data, error } = await auth.supabase
    .from("suppliers")
    .insert(row)
    .select("id")
    .single();
  if (error) return internalError("purchase-orders/actions", error);
  return actionData({ id: data.id as string });
}

export async function createPurchaseOrderDraft(
  input: unknown,
): Promise<ActionResult<{ orderIds: string[]; count: number }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(createPurchaseOrderDraftSchema, input);
  if ("error" in parsed) return parsed;

  const workspaceId = parsed.data.workspaceId;
  const denied = await requireChef(auth.supabase, workspaceId);
  if (denied) return denied;

  if (parsed.data.sourceAlerts) {
    const { data: hasAlerts } = await auth.supabase.rpc("workspace_has_feature", {
      p_workspace_id: workspaceId,
      p_feature: "stockAlerts",
    });
    if (!hasAlerts) {
      return actionError(
        "UPGRADE_REQUIRED",
        "Upozorenja o zalihama su dostupna od Pro paketa.",
      );
    }
  }

  if (parsed.data.sourceTrebovanje) {
    const { data: hasPo } = await auth.supabase.rpc("workspace_has_feature", {
      p_workspace_id: workspaceId,
      p_feature: "purchaseOrders",
    });
    if (!hasPo) {
      return actionError(
        "UPGRADE_REQUIRED",
        "Narudžbine iz trebovanja su dostupne od Pro paketa.",
      );
    }
  }

  const selectedIds = [...new Set(parsed.data.ingredientIds ?? [])];
  const ingredients = await loadDraftSource<DraftIngredient>((from, to) => {
    let query = auth.supabase.from("ingredients")
      .select("id, name, unit, par_level, current_stock, pack_size, supplier_id")
      .eq("workspace_id", workspaceId);
    if (selectedIds.length) query = query.in("id", selectedIds);
    return query.order("id").range(from, to);
  });
  if ("error" in ingredients) return ingredients;
  const list = ingredients.data;
  if (selectedIds.length && list.length !== selectedIds.length) {
    return actionError("VALIDATION_ERROR", "Izabrani sastojci više nisu dostupni. Osveži listu.");
  }

  type Cand = {
    ingredientId: string;
    name: string;
    unit: string;
    supplierId: string | null;
    parLevel?: number | null;
    currentStock?: number | null;
    packSize?: number | null;
    trebovanjeNeed?: number | null;
  };

  const candidates: Cand[] = [];

  if (parsed.data.sourceAlerts) {
    for (const row of list) {
      const par = row.par_level == null ? null : Number(row.par_level);
      const cur = Number(row.current_stock) || 0;
      if (par == null || !(cur < par)) continue;
      candidates.push({
        ingredientId: row.id as string,
        name: row.name as string,
        unit: row.unit as string,
        supplierId: (row.supplier_id as string | null) ?? null,
        parLevel: par,
        currentStock: cur,
        packSize: row.pack_size == null ? null : Number(row.pack_size),
      });
    }
  }

  if (parsed.data.sourceTrebovanje) {
    const batches = [];
    for (let offset = 0; offset < list.length; offset += 200) {
      const ids = list.slice(offset, offset + 200).map((row) => row.id);
      batches.push(loadDraftSource<{ ingredient_id: string; qty: number; min_qty: number }>((from, to) =>
        auth.supabase.from("stock_levels").select("ingredient_id, qty, min_qty")
          .eq("workspace_id", workspaceId).in("ingredient_id", ids).order("id").range(from, to),
      ));
    }
    const loaded = await Promise.all(batches);
    const levels: Array<{ ingredient_id: string; qty: number; min_qty: number }> = [];
    for (const batch of loaded) {
      if ("error" in batch) return batch;
      levels.push(...batch.data);
    }
    if (levels.length > DRAFT_SOURCE_MAX_ROWS) {
      return actionError("VALIDATION_ERROR", "Previše stavki. Izaberi sastojke za narudžbinu.");
    }

    const byId = new Map(list.map((row) => [row.id as string, row]));
    for (const level of levels) {
      const ing = byId.get(level.ingredient_id as string);
      if (!ing) continue;
      const qty = Number(level.qty) || 0;
      const min = Number(level.min_qty) || 0;
      if (!(qty < min)) continue;
      candidates.push({
        ingredientId: ing.id as string,
        name: ing.name as string,
        unit: ing.unit as string,
        supplierId: (ing.supplier_id as string | null) ?? null,
        parLevel: ing.par_level == null ? null : Number(ing.par_level),
        currentStock: Number(ing.current_stock) || 0,
        packSize: ing.pack_size == null ? null : Number(ing.pack_size),
        trebovanjeNeed: Math.max(0, min - qty),
      });
    }
  }

  // Trebovanje requests (§6.2): selected pending rows add their quantity.
  const requestRows: Array<{ id: string }> = [];
  if (parsed.data.sourceTrebovanje && parsed.data.requestIds?.length) {
    const { data: reqs, error: reqError } = await auth.supabase
      .from("stock_requests")
      .select("id, ingredient_id, qty")
      .eq("workspace_id", workspaceId)
      .eq("status", "na_cekanju")
      .in("id", parsed.data.requestIds);
    if (reqError) return internalError("purchase-orders/actions", reqError);
    const byId = new Map(list.map((row) => [row.id as string, row]));
    if ((reqs?.length ?? 0) !== new Set(parsed.data.requestIds).size ||
      (reqs ?? []).some((req) => !byId.has(req.ingredient_id))) {
      return mapRpcError({ message: "REQUEST_NOT_PENDING" });
    }
    const sums = new Map<string, number>();
    for (const req of reqs ?? []) {
      if (!byId.has(req.ingredient_id)) continue;
      requestRows.push({ id: req.id });
      sums.set(req.ingredient_id, (sums.get(req.ingredient_id) ?? 0) + (Number(req.qty) || 0));
    }
    for (const [ingredientId, need] of sums) {
      const ing = byId.get(ingredientId)!;
      candidates.push({
        ingredientId,
        name: ing.name as string,
        unit: ing.unit as string,
        supplierId: (ing.supplier_id as string | null) ?? null,
        packSize: ing.pack_size == null ? null : Number(ing.pack_size),
        trebovanjeNeed: need,
      });
    }
  }

  const edited = new Map((parsed.data.quantities ?? []).map((q) => [q.ingredientId, q.qty]));
  const merged = applyEditedQuantities(mergeOrderCandidates(candidates), edited);
  if (merged.length === 0) {
    return actionError("VALIDATION_ERROR", "Nema stavki za narudžbinu.");
  }

  const { data, error } = await auth.supabase.rpc("create_purchase_order_drafts", {
    p_workspace_id: workspaceId,
    p_lines: merged.map((line) => ({ ingredient_id: line.ingredientId, qty_ordered: line.qty })),
    p_request_ids: requestRows.map((row) => row.id),
    p_source_alerts: parsed.data.sourceAlerts,
    p_source_trebovanje: parsed.data.sourceTrebovanje,
  });
  if (error) return mapRpcError(error);
  if (!Array.isArray(data) || !data.length || !data.every((id) => typeof id === "string")) {
    return internalError("purchase-orders/actions", { message: "Invalid draft transaction response" });
  }
  const orderIds = data as string[];
  if (requestRows.length > 0) revalidatePath("/trebovanje");

  return actionData({ orderIds, count: orderIds.length });
}

export async function replacePurchaseOrderDraftItems(
  input: unknown,
): Promise<ActionResult<{ orderId: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(updatePurchaseOrderDraftItemsSchema, input);
  if ("error" in parsed) return parsed;

  const { data: order, error: orderError } = await auth.supabase
    .from("purchase_orders")
    .select("id, workspace_id, status")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (orderError) return internalError("purchase-orders/actions", orderError);
  if (!order) return actionError("NOT_FOUND", "Narudžbina nije pronađena.");
  if (order.status !== "nacrt") {
    return actionError("VALIDATION_ERROR", "Samo nacrt se može menjati.");
  }

  const denied = await requireChef(auth.supabase, order.workspace_id as string);
  if (denied) return denied;

  const { error } = await auth.supabase.rpc("replace_purchase_order_draft_items", {
    p_order_id: order.id,
    p_items: parsed.data.items.map((item) => ({
      ingredient_id: item.ingredientId ?? null,
      ingredient_name_snapshot: item.ingredientName,
      unit: item.unit,
      qty_ordered: item.qtyOrdered,
    })),
  });
  if (error) return mapRpcError(error);

  return actionData({ orderId: order.id as string });
}

export async function getPurchaseOrderText(
  input: unknown,
): Promise<ActionResult<{ text: string; waLink: string | null; phone: string | null; email: string | null; orderId: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const orderIdParse = parseActionInput(orderIdOnlySchema, input);
  if ("error" in orderIdParse) return orderIdParse;

  const { data: order, error } = await auth.supabase
    .from("purchase_orders")
    .select(
      "id, number, status, created_at, workspace_id, supplier_id, suppliers ( name, contact_phone, contact_email ), purchase_order_items ( ingredient_name_snapshot, qty_ordered, unit ), workspaces ( name )",
    )
    .eq("id", orderIdParse.data.orderId)
    .maybeSingle();

  if (error) return internalError("purchase-orders/actions", error);
  if (!order) return actionError("NOT_FOUND", "Narudžbina nije pronađena.");

  const denied = await requireChef(auth.supabase, order.workspace_id as string);
  if (denied) return denied;

  const supplier = Array.isArray(order.suppliers) ? order.suppliers[0] : order.suppliers;
  const workspace = Array.isArray(order.workspaces)
    ? order.workspaces[0]
    : order.workspaces;
  const items = (order.purchase_order_items ?? []) as Array<{
    ingredient_name_snapshot: string;
    qty_ordered: number;
    unit: string;
  }>;

  // Template lives on the workspace's first venue (Podešavanja → Restoran).
  const { data: venue } = await auth.supabase
    .from("venues")
    .select("po_message_template")
    .eq("workspace_id" as "id", order.workspace_id as string)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const text = formatPurchaseOrderText({
    workspaceName: (workspace as { name?: string } | null)?.name ?? "Foodrino",
    orderNumber: Number(order.number) || 0,
    status: order.status as string,
    supplierName: (supplier as { name?: string } | null)?.name ?? null,
    createdAt: order.created_at as string,
    lines: items.map((item) => ({
      name: item.ingredient_name_snapshot,
      qty: Number(item.qty_ordered) || 0,
      unit: item.unit,
    })),
  }, (venue as { po_message_template?: string | null } | null)?.po_message_template);

  const contact = supplier as { contact_phone?: string | null; contact_email?: string | null } | null;
  const phone = contact?.contact_phone;
  return actionData({
    text,
    waLink: waMeLink(phone),
    phone: normalizePhoneForWa(phone),
    email: contact?.contact_email?.trim() || null,
    orderId: order.id as string,
  });
}

export async function markPurchaseOrderCopied(
  input: unknown,
): Promise<ActionResult<{ orderId: string; status: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(markOrderSentSchema, input);
  if ("error" in parsed) return parsed;

  const { data, error } = await auth.supabase.rpc("mark_purchase_order_sent", {
    p_order_id: parsed.data.orderId,
    p_sent_to: parsed.data.sentTo ?? "clipboard",
  });

  if (error) return mapRpcError(error);
  const row = data as { id?: string; status?: string } | null;
  return actionData({
    orderId: row?.id ?? parsed.data.orderId,
    status: row?.status ?? "poslato",
  });
}

export async function receivePurchaseOrder(
  input: unknown,
): Promise<ActionResult<{ orderId: string; status: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(receivePurchaseOrderSchema, input);
  if ("error" in parsed) return parsed;

  const lines = parsed.data.lines.map((line) => ({
    item_id: line.itemId,
    qty_received: line.qtyReceived,
    unit_price: line.unitPrice ?? null,
  }));

  const { data, error } = await auth.supabase.rpc("receive_purchase_order", {
    p_order_id: parsed.data.orderId,
    p_lines: lines,
  });

  if (error) return mapRpcError(error);
  const row = data as { id?: string; status?: string } | null;
  // The RPC closes linked trebovanje requests in the same transaction (§6.2).
  if (row?.status === "primljeno") revalidatePath("/trebovanje");
  return actionData({
    orderId: row?.id ?? parsed.data.orderId,
    status: row?.status ?? "primljeno",
  });
}
