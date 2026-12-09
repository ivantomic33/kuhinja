"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ADDRESS_MAX,
  FLOOR_ITEM_KINDS,
  FLOOR_SEATS,
  FLOOR_SHAPES,
  FLOOR_ZONES,
  HALL_MAX,
  HALL_MIN,
  ITEM_SIZE_MIN,
  MAX_ITEMS,
  MAX_TABLES,
  MENU_MAX_ITEMS,
  MENU_NAME_MAX,
  MENU_PRICE_MAX,
  RESERVATION_MINUTES_MAX,
  RESERVATION_MINUTES_MIN,
  TABLE_NAME_MAX,
  duplicateTableName,
  toFloorTable,
  type FloorRoom,
  type FloorTable,
  type FloorTableRow,
  type MenuItem,
  type VenueLocation,
} from "@/lib/floor/layout";
import { emailReservationCancelled, emailReservationConfirmed } from "@/lib/floor/reservation-email";
import { actionData, actionError, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";

const tableSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1, "Svaki sto mora imati naziv.").max(TABLE_NAME_MAX, "Naziv stola je predugačak."),
  shape: z.enum(FLOOR_SHAPES),
  seats: z.literal(FLOOR_SEATS),
  x: z.number().int().min(0).max(HALL_MAX),
  y: z.number().int().min(0).max(HALL_MAX),
  rotation: z.number().int().min(0).max(359),
  zone: z.enum(FLOOR_ZONES),
}).strict();

const itemSchema = z.object({
  kind: z.enum(FLOOR_ITEM_KINDS),
  x: z.number().int().min(0).max(HALL_MAX),
  y: z.number().int().min(0).max(HALL_MAX),
  w: z.number().int().min(ITEM_SIZE_MIN).max(HALL_MAX),
  h: z.number().int().min(ITEM_SIZE_MIN).max(HALL_MAX),
  rotation: z.number().int().min(0).max(359),
}).strict();

const side = z.number().int().min(HALL_MIN, "Sala mora biti bar 3 m.").max(HALL_MAX, "Sala može biti najviše 50 m.");

const saveSchema = z.object({
  room: z.object({
    width: side,
    height: side,
    items: z.array(itemSchema).max(MAX_ITEMS, `Najviše ${MAX_ITEMS} elemenata.`),
  }).strict(),
  tables: z.array(tableSchema).max(MAX_TABLES, `Najviše ${MAX_TABLES} stolova.`),
}).strict().refine(
  ({ room, tables }) => [...tables, ...room.items].every((p) => p.x <= room.width && p.y <= room.height),
  "Neki sto ili element je van sale.",
);

/** Replace the active workspace's room and tables (manager+, Pro+; enforced again in save_floor_layout). */
export async function saveFloorLayout(input: unknown): Promise<ActionResult<{ room: FloorRoom; tables: FloorTable[] }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(saveSchema, input);
  if ("error" in parsed) return parsed;

  const duplicate = duplicateTableName(parsed.data.tables);
  if (duplicate) return actionError("VALIDATION_ERROR", `Naziv "${duplicate}" se ponavlja.`);

  // save_floor_layout nije u generisanim tipovima.
  const db = member.supabase as unknown as {
    rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };
  const { room, tables } = parsed.data;
  const { data, error } = await db.rpc("save_floor_layout", {
    p_workspace_id: member.workspaceId,
    p_width: room.width,
    p_height: room.height,
    p_items: room.items,
    p_tables: tables,
  });
  if (error) {
    if (error.message?.includes("UPGRADE_REQUIRED")) {
      return actionError("UPGRADE_REQUIRED", "Stolovi su deo Pro paketa i višeg.");
    }
    if (error.code === "42501") return actionError("FORBIDDEN", "Raspored stolova menja vlasnik ili menadžer.");
    if (error.code === "23505") return actionError("VALIDATION_ERROR", "Dva stola imaju isti naziv.");
    return internalError("floor:save", error);
  }

  revalidatePath("/stolovi");
  return actionData({ room, tables: ((data ?? []) as FloorTableRow[]).map(toFloorTable) });
}

type Rpc = { rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }> };

function floorRpcError(context: string, error: { code?: string; message?: string }) {
  if (error.message?.includes("UPGRADE_REQUIRED")) return actionError("UPGRADE_REQUIRED", "Stolovi su deo Pro paketa i višeg.");
  if (error.code === "42501") return actionError("FORBIDDEN", "Ovo menja vlasnik ili menadžer.");
  return internalError(context, error);
}

const menuSchema = z.object({
  items: z.array(z.object({
    name: z.string().trim().min(1, "Svako jelo mora imati naziv.").max(MENU_NAME_MAX, "Naziv jela je predugačak."),
    price: z.number().min(0, "Cena ne može biti negativna.").max(MENU_PRICE_MAX, "Cena je prevelika."),
  }).strict()).max(MENU_MAX_ITEMS, `Najviše ${MENU_MAX_ITEMS} jela.`),
}).strict();

/** Replace the menu guests see on the reservations page (manager+, Pro+). */
export async function saveVenueMenu(input: unknown): Promise<ActionResult<{ items: MenuItem[] }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(menuSchema, input);
  if ("error" in parsed) return parsed;
  const items = parsed.data.items.map((i) => ({ name: i.name, price: Math.round(i.price * 100) / 100 }));
  const { error } = await (member.supabase as unknown as Rpc).rpc("save_venue_menu", { p_workspace_id: member.workspaceId, p_items: items });
  if (error) return floorRpcError("floor:menu", error);
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ items });
}

const locationSchema = z.object({
  address: z.string().trim().min(1, "Upiši adresu lokala.").max(ADDRESS_MAX, "Adresa je predugačka."),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
}).strict();

/** Address and map pin guests see first when they open the venue (manager+, Pro+). */
export async function saveVenueLocation(input: unknown): Promise<ActionResult<VenueLocation>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(locationSchema, input);
  if ("error" in parsed) return parsed;
  const { address, lat, lng } = parsed.data;
  const { error } = await (member.supabase as unknown as Rpc).rpc("save_venue_location", {
    p_workspace_id: member.workspaceId,
    p_address: address,
    p_lat: lat,
    p_lng: lng,
  });
  if (error) return floorRpcError("floor:location", error);
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ address, lat, lng });
}

const availableSchema = z.object({ tableId: z.uuid(), available: z.boolean() }).strict();

/** Mark a table "nije slobodan" (or free again) for guests. */
export async function setTableAvailable(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(availableSchema, input);
  if ("error" in parsed) return parsed;
  const { error } = await (member.supabase as unknown as Rpc).rpc("set_floor_table_available", {
    p_table_id: parsed.data.tableId,
    p_available: parsed.data.available,
  });
  if (error) return floorRpcError("floor:available", error);
  revalidatePath("/stolovi");
  return actionData({ ok: true });
}

const statusSchema = z.object({
  reservationId: z.uuid(),
  status: z.enum(["confirmed", "rejected", "done", "cancelled"]),
}).strict();

/** Owner confirms, rejects, finishes or cancels a reservation; the guest gets an email on confirm/reject/cancel. */
export async function setReservationStatus(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(statusSchema, input);
  if ("error" in parsed) return parsed;
  const { reservationId, status } = parsed.data;
  // table_reservations nije u generisanim tipovima; RLS (član lokala) važi.
  const db = member.supabase as unknown as { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  type Row = { email: string; table_name: string; status: string; starts_at: string };
  const read = async () =>
    ((await db.from("table_reservations").select("email, table_name, status, starts_at").eq("id", reservationId).maybeSingle()) as { data: Row | null }).data;
  const before = await read();
  const { error } = await (member.supabase as unknown as Rpc).rpc("set_table_reservation_status", {
    p_reservation_id: reservationId,
    p_status: status,
  });
  if (error) return floorRpcError("floor:reservation-status", error);
  // The RPC skips invalid transitions: email only when the status really changed.
  const after = await read();
  if (after && before?.status !== status && after.status === status && status !== "done") {
    const notice = { venue: member.name, table: after.table_name, email: after.email, startsAt: after.starts_at };
    if (status === "confirmed") await emailReservationConfirmed(notice);
    else await emailReservationCancelled({ ...notice, rejected: status === "rejected" });
  }
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ ok: true });
}

const minutesSchema = z.object({
  minutes: z.number().int().min(RESERVATION_MINUTES_MIN, `Najmanje ${RESERVATION_MINUTES_MIN} minuta.`).max(RESERVATION_MINUTES_MAX, `Najviše ${RESERVATION_MINUTES_MAX} minuta.`),
}).strict();

/** How long one reservation holds a table (manager+, Pro+). */
export async function setReservationMinutes(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(minutesSchema, input);
  if ("error" in parsed) return parsed;
  const { error } = await (member.supabase as unknown as Rpc).rpc("set_reservation_minutes", {
    p_workspace_id: member.workspaceId,
    p_minutes: parsed.data.minutes,
  });
  if (error) return floorRpcError("floor:reservation-minutes", error);
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ ok: true });
}

const publicSchema = z.object({ public: z.boolean() }).strict();

/** S4: the venue appears on /rezervacije only after the owner switches this on (manager+, Pro+). */
export async function setReservationsPublic(input: unknown): Promise<ActionResult<{ public: boolean }>> {
  const member = await requireWorkspaceMember("manager");
  if ("error" in member) return member;
  const parsed = parseActionInput(publicSchema, input);
  if ("error" in parsed) return parsed;
  const { error } = await (member.supabase as unknown as Rpc).rpc("set_reservations_public", {
    p_workspace_id: member.workspaceId,
    p_public: parsed.data.public,
  });
  if (error) return floorRpcError("floor:reservations-public", error);
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ public: parsed.data.public });
}
