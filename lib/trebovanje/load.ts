import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { belgradeToday } from "@/lib/stock/math";
import { buildShoppingList, firstName, shoppingCount, type ListMember } from "./list";
import {
  NEEDED_BY,
  REQUEST_STATUSES,
  type CookIngredientOption,
  type CookRequestRow,
  type CookShortageRow,
  type NeededBy,
  type RequestStatus,
  type ShoppingRow,
} from "./types";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

export async function loadActiveVenueId(supabase: ServerClient, workspaceId: string): Promise<string | null> {
  const { data } = await supabase
    .from("venues")
    .select("id")
    .eq("workspace_id" as "id", workspaceId)
    .order("created_at", { ascending: true })
    .limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

export type ChefTrebovanjeData = {
  venueId: string | null;
  rows: ShoppingRow[];
  suppliers: Array<{ id: string; name: string }>;
  ingredientOptions: CookIngredientOption[];
  stockItemCount: number;
  loadError: boolean;
};

/** Šef shopping list (§9.7). Chef+ only: reads prices. */
export async function loadChefTrebovanje(supabase: ServerClient, workspaceId: string): Promise<ChefTrebovanjeData> {
  const venueId = await loadActiveVenueId(supabase, workspaceId);
  if (!venueId) {
    return { venueId: null, rows: [], suppliers: [], ingredientOptions: [], stockItemCount: 0, loadError: false };
  }
  const [levelsRes, ingredientsRes, suppliersRes, requestsRes, membersRes] = await Promise.all([
    supabase.from("stock_levels").select("ingredient_id, qty, min_qty, used_today, used_on").eq("venue_id", venueId).limit(1000),
    supabase
      .from("ingredients")
      .select("id, name, unit, price, supplier_id, pack_size" as "id, name, unit, price")
      .eq("workspace_id" as "id", workspaceId)
      .order("name", { ascending: true })
      .limit(1000),
    supabase.from("suppliers").select("id, name").eq("workspace_id", workspaceId).limit(500),
    supabase
      .from("stock_requests")
      .select("id, ingredient_id, qty, reason, requested_by")
      .eq("venue_id", venueId)
      .eq("status", "na_cekanju")
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.rpc("list_workspace_members", { p_workspace_id: workspaceId }),
  ]);

  const ingredients = ((ingredientsRes.data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ""),
    unit: String(row.unit ?? ""),
    price: num(row.price),
    supplierId: (row.supplier_id as string | null) ?? null,
    packSize: row.pack_size == null ? null : num(row.pack_size),
  }));
  const levels = (levelsRes.data ?? []).map((row) => ({
    ingredientId: String(row.ingredient_id),
    qty: num(row.qty),
    min: num(row.min_qty),
    usedToday: num(row.used_today),
    usedOn: String(row.used_on ?? ""),
  }));
  const members: ListMember[] = ((membersRes.data ?? []) as Array<{ user_id: string; role: string; full_name: string | null }>)
    .map((m) => ({ userId: m.user_id, role: m.role, firstName: firstName(m.full_name) }));
  const requests = (requestsRes.data ?? []).map((row) => ({
    id: String(row.id),
    ingredientId: String(row.ingredient_id),
    qty: num(row.qty),
    reason: (row.reason as string | null) ?? null,
    requestedBy: String(row.requested_by),
  }));

  return {
    venueId,
    rows: buildShoppingList({ levels, ingredients, requests, members, today: belgradeToday() }),
    suppliers: (suppliersRes.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "") })),
    ingredientOptions: ingredients.map(({ id, name, unit }) => ({ id, name, unit })),
    stockItemCount: levels.length,
    loadError: Boolean(levelsRes.error || ingredientsRes.error || requestsRes.error),
  };
}

export type CookTrebovanjeData = {
  venueId: string | null;
  options: CookIngredientOption[];
  requests: CookRequestRow[];
  shortages: CookShortageRow[];
  loadError: boolean;
};

const asNeededBy = (v: unknown): NeededBy =>
  (NEEDED_BY as readonly string[]).includes(String(v)) ? (v as NeededBy) : "sutra_ujutru";
const asStatus = (v: unknown): RequestStatus =>
  (REQUEST_STATUSES as readonly string[]).includes(String(v)) ? (v as RequestStatus) : "na_cekanju";

/** Kuvar requests (§9.7). Only cook RPCs; every row rebuilt from an allow-list (no prices). */
export async function loadCookTrebovanje(supabase: ServerClient, workspaceId: string): Promise<CookTrebovanjeData> {
  const venueId = await loadActiveVenueId(supabase, workspaceId);
  if (!venueId) return { venueId: null, options: [], requests: [], shortages: [], loadError: false };
  const [optionsRes, mineRes, shortRes] = await Promise.all([
    supabase.rpc("cook_ingredient_options", { p_workspace_id: workspaceId }),
    supabase.rpc("cook_my_requests", { p_venue_id: venueId }),
    supabase.rpc("cook_shortages", { p_venue_id: venueId }),
  ]);
  const options = ((optionsRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id), name: String(row.name ?? ""), unit: String(row.unit ?? ""),
  }));
  const requests = ((mineRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    ingredientName: String(row.ingredient_name ?? ""),
    qty: num(row.qty),
    unit: String(row.unit ?? ""),
    neededBy: asNeededBy(row.needed_by),
    reason: (row.reason as string | null) ?? null,
    status: asStatus(row.status),
    createdAt: String(row.created_at ?? ""),
    purchaseOrderNumber: row.purchase_order_number == null ? null : String(row.purchase_order_number),
  }));
  const shortages = ((shortRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    ingredientId: String(row.ingredient_id),
    name: String(row.name ?? ""),
    unit: String(row.unit ?? ""),
    qty: row.status === "zahtev" ? num(row.qty) : Math.max(0, num(row.min_qty) - num(row.qty)),
    status: (row.status === "nestalo" || row.status === "zahtev" ? row.status : "nisko") as CookShortageRow["status"],
  }));
  return { venueId, options, requests, shortages, loadError: Boolean(optionsRes.error || mineRes.error || shortRes.error) };
}

/** Nav badge: rows on the šef list. Null on any error (badge hidden). */
export async function loadTrebovanjeCount(supabase: ServerClient, workspaceId: string): Promise<number | null> {
  try {
    const venueId = await loadActiveVenueId(supabase, workspaceId);
    if (!venueId) return null;
    const [levels, requests] = await Promise.all([
      supabase.from("stock_levels").select("ingredient_id, qty, min_qty").eq("venue_id", venueId).limit(1000),
      supabase.from("stock_requests").select("ingredient_id").eq("venue_id", venueId).eq("status", "na_cekanju").limit(500),
    ]);
    if (levels.error || requests.error) return null;
    return shoppingCount(
      (levels.data ?? []).map((l) => ({ ingredientId: String(l.ingredient_id), qty: num(l.qty), min: num(l.min_qty) })),
      (requests.data ?? []).map((r) => String(r.ingredient_id)),
    );
  } catch {
    return null;
  }
}

/**
 * The one Trebovanje count (P §4.2, D26: ispod minimuma + nestalo + zahtevi na čekanju).
 * Request-scoped and keyed by workspace, so the nav badge (shell) and the Tabla
 * card read the same query result within one render.
 */
export const sharedTrebovanjeCount = cache(async (workspaceId: string): Promise<number | null> => {
  const supabase = await createClient();
  return loadTrebovanjeCount(supabase, workspaceId);
});
