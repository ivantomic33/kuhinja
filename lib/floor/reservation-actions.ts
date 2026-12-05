"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { emailReservation } from "@/lib/floor/reservation-email";
import { actionData, actionError, internalError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { clientIp } from "@/lib/security/client-ip";
import { emailKey, hitRateLimit, type RateLimitRule } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const IP_LIMIT: RateLimitRule = { bucket: "reservation:ip", limit: 10, windowSeconds: 3600 };
const EMAIL_LIMIT: RateLimitRule = { bucket: "reservation:email", limit: 5, windowSeconds: 3600 };

const reserveSchema = z.object({
  tableId: z.uuid(),
  email: z.email("Upiši ispravan email.").max(254),
  phone: z.string().trim().regex(/^\+?[0-9 ()/-]{6,30}$/, "Upiši ispravan broj telefona."),
  note: z.string().trim().max(500, "Napomena može imati najviše 500 znakova.").optional().default(""),
}).strict();

type Reserved = { id: string; workspace_id: string; workspace_name: string; table_name: string; seats: number };

/** Public: a guest reserves a free table. No login; rate limited per IP and email. */
export async function createTableReservation(input: unknown): Promise<ActionResult<{ tableName: string }>> {
  const parsed = parseActionInput(reserveSchema, input);
  if ("error" in parsed) return parsed;
  const { tableId, email, phone, note } = parsed.data;

  const ip = clientIp(await headers());
  if (!(await hitRateLimit(IP_LIMIT, ip)) || !(await hitRateLimit(EMAIL_LIMIT, emailKey(email)))) {
    return actionError("RATE_LIMITED", "Previše rezervacija za kratko vreme. Pokušaj kasnije.");
  }

  // create_table_reservation nije u generisanim tipovima; izvršava ga samo service_role.
  const admin = createAdminClient();
  const { data, error } = await (admin as unknown as {
    rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  }).rpc("create_table_reservation", { p_table_id: tableId, p_email: email, p_phone: phone, p_note: note });
  if (error) {
    if (error.message?.includes("TABLE_TAKEN")) return actionError("VERSION_CONFLICT", "Ovaj sto je upravo zauzet. Izaberi drugi.");
    if (error.message?.includes("TABLE_NOT_FOUND")) return actionError("NOT_FOUND", "Sto više nije dostupan za rezervaciju.");
    return internalError("reservation:create", error);
  }

  const reserved = data as Reserved;
  await emailReservation(admin, reserved.workspace_id, {
    venue: reserved.workspace_name,
    table: reserved.table_name,
    seats: reserved.seats,
    email,
    phone,
    note,
  });

  revalidatePath("/rezervacije");
  revalidatePath("/stolovi");
  return actionData({ tableName: reserved.table_name });
}
