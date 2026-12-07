"use server";

import { z } from "zod";
import { requireAdminAction } from "@/lib/admin/guard";
import { actionData, actionError, isActionError, parseActionInput, requireActionUser } from "@/lib/server/action";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { MESSAGE_LIMIT, MESSAGES_PER_PAGE, SUBJECT_LIMIT } from "./tickets";

const body = z.string().trim().min(1, "Unesi poruku.").max(MESSAGE_LIMIT, "Poruka je preduga.");
const ticketId = z.string().uuid();
const reply = z.object({ ticketId, body }).strict();

/** The RPCs enforce per-user limits (5 tickets/2 h, 20/day, 30 replies/10 min). */
const RATE_LIMITED_MESSAGE = "Poslao si previše poruka podršci. Pokušaj ponovo malo kasnije.";
const TICKET_LIMIT_MESSAGE = "Možeš da otvoriš najviše 5 novih razgovora u 2 sata. Pokušaj ponovo kasnije.";
const CLOSED_MESSAGE = "Ovaj razgovor je zatvoren jer je problem rešen. Otvori novi tiket ako ti treba pomoć.";
function isRateLimited(error: { message?: string } | null): boolean {
  return !!error?.message?.includes("SUPPORT_RATE_LIMITED");
}

export async function createSupportTicket(input: unknown) {
  const parsed = parseActionInput(z.object({
    subject: z.string().trim().min(1, "Unesi naslov tiketa.").max(SUBJECT_LIMIT, "Naslov je predug."),
    body,
  }).strict(), input);
  if (isActionError(parsed)) return parsed;
  const session = await requireActionUser();
  if (isActionError(session)) return session;
  const { data, error } = await session.supabase.rpc("support_ticket_create", {
    p_subject: parsed.data.subject,
    p_body: parsed.data.body,
  });
  if (isRateLimited(error)) return actionError("RATE_LIMITED", TICKET_LIMIT_MESSAGE);
  if (error || typeof data !== "string") return actionError("INTERNAL_ERROR", "Tiket nije poslat. Pokušaj ponovo.");
  return actionData({ id: data });
}

async function sendReply(input: unknown, asSupport: boolean) {
  const parsed = parseActionInput(reply, input);
  if (isActionError(parsed)) return parsed;
  const session = asSupport ? await requireAdminAction("support") : await requireActionUser();
  if (isActionError(session)) return session;
  const { error } = await session.supabase.rpc("support_ticket_reply", {
    p_ticket_id: parsed.data.ticketId,
    p_body: parsed.data.body,
    p_as_support: asSupport,
  });
  if (isRateLimited(error)) return actionError("RATE_LIMITED", RATE_LIMITED_MESSAGE);
  if (error?.message?.includes("SUPPORT_TICKET_CLOSED")) return actionError("FORBIDDEN", CLOSED_MESSAGE);
  return error ? actionError("INTERNAL_ERROR", "Poruka nije poslata. Pokušaj ponovo.") : actionData({ ok: true });
}

export async function sendUserTicketReply(input: unknown) {
  return sendReply(input, false);
}

export async function sendStaffTicketReply(input: unknown) {
  return sendReply(input, true);
}

export async function resolveSupportTicket(input: unknown) {
  const parsed = parseActionInput(ticketId, input);
  if (isActionError(parsed)) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const { error } = await session.supabase.rpc("support_ticket_resolve", { p_ticket_id: parsed.data });
  return error ? actionError("INTERNAL_ERROR", "Status tiketa nije sačuvan.") : actionData({ ok: true });
}

export async function markSupportRepliesRead(input: unknown) {
  const parsed = parseActionInput(z.object({
    ticketId,
    messageIds: z.array(z.string().uuid()).min(1).max(MESSAGES_PER_PAGE),
  }).strict(), input);
  if (isActionError(parsed)) return parsed;
  if (!(await getServerUser())) return actionError("UNAUTHORIZED", "Prijavi se ponovo.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("support_ticket_mark_read", {
    p_ticket_id: parsed.data.ticketId,
    p_message_ids: parsed.data.messageIds,
  });
  return error ? actionError("INTERNAL_ERROR", "Poruke nisu označene kao pročitane.") : actionData({ ok: true });
}

export async function getSupportUnreadCount(): Promise<number | null> {
  if (!(await getServerUser())) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("support_ticket_unread_count");
  return !error && typeof data === "number" ? data : null;
}
