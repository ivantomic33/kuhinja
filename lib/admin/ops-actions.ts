"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CONFIRM_WORDS, confirmWordMatches } from "@/lib/admin/confirm-words";
import { adminRpcError } from "@/lib/admin/errors";
import { requestMeta, requireAdminAction, type AdminSession } from "@/lib/admin/guard";
import { BULK_MAX, BULK_RESEND_MAX, EXTEND_DAYS, TICKET_TAGS, gdprFileName } from "@/lib/admin/ops-filters";
import { authOrigin } from "@/lib/auth/origin";
import { paddleClient } from "@/lib/billing/paddle-server";
import { actionData, actionError, isActionError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAnonClient } from "@/lib/supabase/server";
import { BillingBusyError, withBillingLock } from "@/supabase/functions/_shared/billing-lock";
import { cancelCustomerBilling } from "@/supabase/functions/_shared/paddle-checkout";

/**
 * Admin operations added with the ops migration (tickets staff tools, bulk
 * actions, GDPR). Same rules as lib/admin/actions.ts: strict input, role +
 * aal2 (+ fresh TOTP where marked) in the app AND again in SQL, audit row
 * written by the RPC.
 */

const reason = z.string().trim().min(3, "Razlog je obavezan.").max(500);
const uuid = z.string().uuid();
const userIds = z.array(uuid).min(1, "Izaberi bar jedan nalog.").max(BULK_MAX, `Najviše ${BULK_MAX} naloga odjednom.`);

async function rpc<T>(session: AdminSession, fn: string, args: Record<string, unknown>, withMeta = true): Promise<ActionResult<T>> {
  const meta = withMeta ? await requestMeta() : null;
  const { data, error } = await session.supabase.rpc(fn, meta ? { ...args, p_ip: meta.ip, p_user_agent: meta.userAgent } : args);
  if (error) {
    const mapped = adminRpcError(error);
    if (mapped.code === "INTERNAL_ERROR") console.error(`[admin:${fn}]`, error.code, error.message);
    return actionError(mapped.code, mapped.message);
  }
  return actionData(data as T);
}

// ---------------------------------------------------------------- Tiketi
export async function setTicketMetaAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(
    z.object({ ticketId: uuid, assignedTo: uuid.nullable(), tags: z.array(z.enum(TICKET_TAGS)).max(TICKET_TAGS.length) }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "support_ticket_set_meta", {
    p_ticket_id: parsed.data.ticketId,
    p_assigned_to: parsed.data.assignedTo,
    p_tags: [...new Set(parsed.data.tags)],
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin/tiketi");
  return actionData({ ok: true });
}

export async function addTicketNoteAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(
    z.object({ ticketId: uuid, body: z.string().trim().min(1, "Beleška je prazna.").max(2000) }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<string>(session, "support_ticket_add_note", { p_ticket_id: parsed.data.ticketId, p_body: parsed.data.body });
  if (isActionError(result)) return result;
  revalidatePath("/admin/tiketi");
  return actionData({ ok: true });
}

export async function saveCannedReplyAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = parseActionInput(
    z.object({
      id: uuid.nullable(),
      title: z.string().trim().min(1, "Naslov je obavezan.").max(80),
      body: z.string().trim().min(1, "Tekst je obavezan.").max(4000),
    }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<string>(session, "support_canned_save", {
    p_id: parsed.data.id,
    p_title: parsed.data.title,
    p_body: parsed.data.body,
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin/tiketi");
  return actionData({ id: String(result.data) });
}

export async function archiveCannedReplyAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ id: uuid }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "support_canned_archive", { p_id: parsed.data.id });
  if (isActionError(result)) return result;
  revalidatePath("/admin/tiketi");
  return actionData({ ok: true });
}

// ---------------------------------------------------------------- Grupne akcije
type BulkTarget = { user_id: string; email: string | null; confirmed: boolean };

/** Resend the signup confirmation to the selected unconfirmed accounts (one audit row). */
export async function bulkResendConfirmationAction(
  input: unknown,
): Promise<ActionResult<{ sent: number; failed: number; skipped: number }>> {
  const parsed = parseActionInput(
    z.object({ userIds: z.array(uuid).min(1).max(BULK_RESEND_MAX, `Najviše ${BULK_RESEND_MAX} naloga odjednom.`), reason }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const ids = [...new Set(parsed.data.userIds)];
  const targets = await rpc<BulkTarget[]>(session, "admin_bulk_targets", { p_user_ids: ids }, false);
  if (isActionError(targets)) return targets;
  const pending = (targets.data ?? []).filter((t) => !t.confirmed && t.email);
  const skipped = ids.length - pending.length;
  if (pending.length === 0) return actionError("VALIDATION_ERROR", "Nijedan izabrani nalog nema nepotvrđen email.");

  const origin = authOrigin(await headers());
  const anon = createAnonClient();
  const done: string[] = [];
  let failed = 0;
  for (const target of pending) {
    const { error } = await anon.auth.resend({
      type: "signup",
      email: target.email!,
      options: { emailRedirectTo: `${origin}/auth/callback?next=/login` },
    });
    if (error) {
      failed += 1;
      console.error("[admin:bulk-resend]", error.status, error.code);
      // Auth email rate limit: the rest would fail the same way.
      if (error.status === 429) {
        failed = pending.length - done.length;
        break;
      }
    } else {
      done.push(target.user_id);
    }
  }
  const logged = await rpc<unknown>(session, "admin_log_bulk", {
    p_action: "user.bulk_resend_confirmation",
    p_user_ids: pending.map((t) => t.user_id),
    p_ok: done.length,
    p_failed: failed,
    p_reason: parsed.data.reason,
  });
  if (isActionError(logged)) return logged;
  revalidatePath("/admin/korisnici");
  return actionData({ sent: done.length, failed, skipped });
}

export async function bulkExtendManualAction(input: unknown): Promise<ActionResult<{ extended: number; skipped: number }>> {
  const parsed = parseActionInput(
    z.object({ userIds, days: z.number().int().refine((d) => (EXTEND_DAYS as readonly number[]).includes(d), "Trajanje: 7, 30, 90 ili 365 dana."), reason }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support", { stepUp: true });
  if (isActionError(session)) return session;
  const result = await rpc<{ extended: number; skipped: number }>(session, "admin_bulk_extend_manual", {
    p_user_ids: [...new Set(parsed.data.userIds)],
    p_days: parsed.data.days,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin", "layout");
  return actionData(result.data);
}

export async function purgeUnconfirmedPreviewAction(): Promise<ActionResult<{ count: number }>> {
  const session = await requireAdminAction("owner");
  if (isActionError(session)) return session;
  const result = await rpc<{ count: number }>(session, "admin_purge_unconfirmed", { p_reason: null, p_dry_run: true });
  if (isActionError(result)) return result;
  return actionData({ count: Number(result.data?.count ?? 0) });
}

export async function purgeUnconfirmedAction(input: unknown): Promise<ActionResult<{ deleted: number; remaining: number }>> {
  const parsed = parseActionInput(z.object({ reason, confirmWord: z.string() }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  if (!confirmWordMatches("purge", parsed.data.confirmWord)) {
    return actionError("VALIDATION_ERROR", `Da potvrdiš, ukucaj ${CONFIRM_WORDS.purge}`);
  }
  const result = await rpc<{ count: number; deleted: number }>(session, "admin_purge_unconfirmed", {
    p_reason: parsed.data.reason,
    p_dry_run: false,
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin", "layout");
  const deleted = Number(result.data?.deleted ?? 0);
  return actionData({ deleted, remaining: Math.max(0, Number(result.data?.count ?? 0) - deleted) });
}

// ---------------------------------------------------------------- GDPR
export async function gdprExportAction(input: unknown): Promise<ActionResult<{ fileName: string; json: string }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_gdpr_export", { p_user_id: parsed.data.userId, p_reason: parsed.data.reason });
  if (isActionError(result)) return result;
  return actionData({ fileName: gdprFileName(parsed.data.userId, new Date()), json: JSON.stringify(result.data, null, 2) });
}

type Preflight = { email: string | null; is_admin: boolean; paddle_customer_id: string | null } | null;

/**
 * Permanent deletion on the user's request. Same order as self-delete
 * (app/api/account/delete): billing lock → cancel open Paddle checkouts →
 * one SQL transaction that writes the audit row and deletes the Auth user.
 */
export async function gdprDeleteAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason, confirmWord: z.string().trim().max(320) }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  if (parsed.data.userId === session.userId) return actionError("FORBIDDEN", "Ne možeš da obrišeš svoj nalog ovde.");

  const pre = await rpc<Preflight>(session, "admin_gdpr_delete_preflight", { p_user_id: parsed.data.userId }, false);
  if (isActionError(pre)) return pre;
  if (!pre.data) return actionError("NOT_FOUND", "Nalog nije pronađen.");
  if (pre.data.is_admin) return actionError("FORBIDDEN", "Admin nalog se ne briše ovde. Prvo ukloni admin ulogu.");
  if (!pre.data.email || pre.data.email.toLowerCase() !== parsed.data.confirmWord.toLowerCase()) {
    return actionError("VALIDATION_ERROR", "Email za potvrdu se ne poklapa.");
  }

  try {
    const admin = createAdminClient();
    const outcome = await withBillingLock(admin, `customer:${parsed.data.userId}`, async () => {
      if (pre.data!.paddle_customer_id) {
        try {
          await cancelCustomerBilling(paddleClient(), pre.data!.paddle_customer_id);
        } catch {
          console.error("[admin:gdpr-delete] Paddle cancellation failed");
          return actionError("INTERNAL_ERROR", "Otkazivanje u Paddle-u nije uspelo. Nalog nije obrisan.");
        }
      }
      return rpc<boolean>(session, "admin_gdpr_delete", {
        p_user_id: parsed.data.userId,
        p_confirm_email: parsed.data.confirmWord,
        p_reason: parsed.data.reason,
      });
    });
    if (isActionError(outcome)) return outcome;
  } catch (error) {
    if (error instanceof BillingBusyError) return actionError("VERSION_CONFLICT", "Naplata za ovaj nalog je upravo u obradi. Pokušaj za minut.");
    console.error("[admin:gdpr-delete]", error instanceof Error ? error.message : "unknown");
    return actionError("INTERNAL_ERROR", "Brisanje nije uspelo. Pokušaj ponovo.");
  }
  revalidatePath("/admin", "layout");
  return actionData({ ok: true });
}
