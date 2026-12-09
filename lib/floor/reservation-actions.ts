"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { emailReservationOwner, emailReservationVerify } from "@/lib/floor/reservation-email";
import { actionData, actionError, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { clientIp } from "@/lib/security/client-ip";
import { emailKey, hitRateLimit, type RateLimitRule } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createAdminClient } from "@/lib/supabase/admin";
import { reserveSchema } from "@/lib/floor/reservation-schema";
import { getSeoSiteUrl } from "@/lib/seo/site";

// failClosed costs nothing here: when the limiter's database is down the reservation RPC fails too.
const IP_LIMIT: RateLimitRule = { bucket: "reservation:ip", limit: 10, windowSeconds: 3600, failClosed: true };
const EMAIL_LIMIT: RateLimitRule = { bucket: "reservation:email", limit: 5, windowSeconds: 3600, failClosed: true };
// Many IPs + many addresses aimed at one venue (needs confirmation: 20/h per venue).
const VENUE_LIMIT: RateLimitRule = { bucket: "reservation:venue", limit: 20, windowSeconds: 3600, failClosed: true };
const CONFIRM_LIMIT: RateLimitRule = { bucket: "reservation_confirm:ip", limit: 30, windowSeconds: 3600 };
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

type Rpc = { rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }> };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

type Reserved = { id: string; workspace_id: string; workspace_name: string; table_name: string; seats: number };

/**
 * Public: a guest asks for a table at a time. No login, so a Turnstile check runs
 * first (bots must not hold tables or burn a real guest's email bucket), then
 * per-IP, per-email and per-venue limits. The row starts unverified and holds the
 * table for 15 minutes; the owner hears about it only after the guest clicks the
 * link in their email (confirmTableReservation).
 */
export async function createTableReservation(input: unknown, turnstileToken?: unknown): Promise<ActionResult<{ tableName: string }>> {
  const parsed = parseActionInput(reserveSchema, input);
  if ("error" in parsed) return parsed;
  const { tableId, email, phone, note, startsAt, guests } = parsed.data;

  const ip = clientIp(await headers());
  if (!(await verifyTurnstile(turnstileToken, ip, "reservation"))) {
    return actionError("FORBIDDEN", "Provera da nisi bot nije uspela. Sačekaj trenutak ili osveži stranicu.");
  }
  if (!(await hitRateLimit(IP_LIMIT, ip)) || !(await hitRateLimit(EMAIL_LIMIT, emailKey(email)))) {
    return actionError("RATE_LIMITED", "Previše rezervacija za kratko vreme. Pokušaj kasnije.");
  }

  const admin = createAdminClient();
  // floor_tables nije u generisanim tipovima.
  const tables = admin as unknown as { from: (t: "floor_tables") => { select: (c: "workspace_id") => { eq: (c: "id", v: string) => { maybeSingle: () => Promise<{ data: { workspace_id: string } | null; error: { message?: string } | null }> } } } };
  const { data: table, error: tableError } = await tables.from("floor_tables").select("workspace_id").eq("id", tableId).maybeSingle();
  if (tableError) return internalError("reservation:table", tableError);
  if (!table) return actionError("NOT_FOUND", "Sto više nije dostupan za rezervaciju.");
  if (!(await hitRateLimit(VENUE_LIMIT, table.workspace_id))) {
    return actionError("RATE_LIMITED", "Ovaj lokal trenutno prima previše rezervacija. Pokušaj kasnije.");
  }

  const token = randomBytes(32).toString("base64url");
  // create_table_reservation nije u generisanim tipovima; izvršava ga samo service_role.
  const { data, error } = await (admin as unknown as Rpc).rpc("create_table_reservation", {
    p_table_id: tableId, p_email: email, p_phone: phone, p_note: note, p_starts_at: startsAt, p_guests: guests, p_token_hash: hashToken(token),
  });
  if (error) {
    if (error.message?.includes("TABLE_TAKEN")) return actionError("VERSION_CONFLICT", "Ovaj sto je upravo zauzet. Izaberi drugi.");
    if (error.message?.includes("TABLE_NOT_FOUND")) return actionError("NOT_FOUND", "Sto više nije dostupan za rezervaciju.");
    if (error.message?.includes("TOO_MANY_GUESTS")) return actionError("VALIDATION_ERROR", "Za ovaj broj gostiju izaberi veći sto.");
    if (error.message?.includes("INVALID_TIME")) return actionError("VALIDATION_ERROR", "Izaberi termin u budućnosti.");
    if (error.message?.includes("TOO_MANY_RESERVATIONS")) return actionError("LIMIT_REACHED", "Već imaš aktivne rezervacije u ovom lokalu.");
    return internalError("reservation:create", error);
  }

  const reserved = data as Reserved;
  await emailReservationVerify(
    { venue: reserved.workspace_name, table: reserved.table_name, seats: reserved.seats, startsAt, guests, email },
    `${getSeoSiteUrl()}/rezervacije/potvrda?t=${token}`,
  );

  revalidatePath("/rezervacije");
  return actionData({ tableName: reserved.table_name });
}

type Confirmed =
  | { already: true }
  | { already: false; workspace_id: string; workspace_name: string; table_name: string; seats: number; starts_at: string; guests: number; email: string; phone: string; note: string };

/**
 * Public: the guest opens the link and presses the button (a form POST, so mail
 * scanners that prefetch links do not confirm). Only then is the owner emailed.
 */
export async function confirmTableReservation(token: unknown): Promise<ActionResult<{ venue: string | null }>> {
  if (typeof token !== "string" || !TOKEN.test(token)) return actionError("NOT_FOUND", "Link je istekao. Rezerviši ponovo.");
  if (!(await hitRateLimit(CONFIRM_LIMIT, clientIp(await headers())))) {
    return actionError("RATE_LIMITED", "Previše pokušaja. Pokušaj kasnije.");
  }
  const admin = createAdminClient();
  const { data, error } = await (admin as unknown as Rpc).rpc("confirm_table_reservation", { p_token_hash: hashToken(token) });
  if (error) {
    if (error.message?.includes("RESERVATION_EXPIRED")) return actionError("NOT_FOUND", "Link je istekao. Rezerviši ponovo.");
    return internalError("reservation:confirm", error);
  }
  const r = data as Confirmed;
  if (r.already) return actionData({ venue: null });

  await emailReservationOwner(admin, r.workspace_id, {
    venue: r.workspace_name, table: r.table_name, seats: r.seats, startsAt: r.starts_at,
    guests: r.guests, email: r.email, phone: r.phone, note: r.note,
  });
  revalidatePath("/stolovi");
  revalidatePath("/rezervacije");
  return actionData({ venue: r.workspace_name });
}
