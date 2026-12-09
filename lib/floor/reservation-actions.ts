"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { emailReservation } from "@/lib/floor/reservation-email";
import { actionData, actionError, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { clientIp } from "@/lib/security/client-ip";
import { emailKey, hitRateLimit, type RateLimitRule } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createAdminClient } from "@/lib/supabase/admin";
import { reserveSchema } from "@/lib/floor/reservation-schema";

// failClosed costs nothing here: when the limiter's database is down the reservation RPC fails too.
const IP_LIMIT: RateLimitRule = { bucket: "reservation:ip", limit: 10, windowSeconds: 3600, failClosed: true };
const EMAIL_LIMIT: RateLimitRule = { bucket: "reservation:email", limit: 5, windowSeconds: 3600, failClosed: true };

type Reserved = { id: string; workspace_id: string; workspace_name: string; table_name: string; seats: number };

/**
 * Public: a guest asks for a table at a time; the owner confirms. No login, so a
 * Turnstile check runs first (bots must not hold tables or burn a real guest's
 * email bucket), then per-IP and per-email limits.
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

  // create_table_reservation nije u generisanim tipovima; izvršava ga samo service_role.
  const admin = createAdminClient();
  const { data, error } = await (admin as unknown as {
    rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  }).rpc("create_table_reservation", { p_table_id: tableId, p_email: email, p_phone: phone, p_note: note, p_starts_at: startsAt, p_guests: guests });
  if (error) {
    if (error.message?.includes("TABLE_TAKEN")) return actionError("VERSION_CONFLICT", "Ovaj sto je upravo zauzet. Izaberi drugi.");
    if (error.message?.includes("TABLE_NOT_FOUND")) return actionError("NOT_FOUND", "Sto više nije dostupan za rezervaciju.");
    if (error.message?.includes("TOO_MANY_GUESTS")) return actionError("VALIDATION_ERROR", "Za ovaj broj gostiju izaberi veći sto.");
    if (error.message?.includes("INVALID_TIME")) return actionError("VALIDATION_ERROR", "Izaberi termin u budućnosti.");
    return internalError("reservation:create", error);
  }

  const reserved = data as Reserved;
  await emailReservation(admin, reserved.workspace_id, {
    venue: reserved.workspace_name,
    table: reserved.table_name,
    seats: reserved.seats,
    startsAt,
    guests,
    email,
    phone,
    note,
  });

  revalidatePath("/rezervacije");
  revalidatePath("/stolovi");
  return actionData({ tableName: reserved.table_name });
}
