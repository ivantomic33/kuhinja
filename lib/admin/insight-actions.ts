"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminRpcError } from "@/lib/admin/errors";
import { requestMeta, requireAdminAction, type AdminSession } from "@/lib/admin/guard";
import { EMPTY_SEARCH, searchQuery, type SearchResults } from "@/lib/admin/insight-filters";
import {
  applyPaddleSubscriptionEvent,
  buildPaddleSubscriptionPayload,
  isSuccessfulApply,
  reconcileEventId,
} from "@/lib/billing/apply-paddle-snapshot";
import { paddleClient } from "@/lib/billing/paddle-server";
import { actionData, actionError, isActionError, parseActionInput, type ActionResult } from "@/lib/server/action";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PaddleSubscription } from "@/supabase/functions/_shared/paddle";

/**
 * Global search and Paddle webhook retry. Role + aal2 checked here and again
 * in SQL; retry/dismiss also need a fresh TOTP and write an audit row.
 */

const eventId = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_]+$/);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUB_ID = /^sub_[a-z0-9]{10,40}$/;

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

// ---------------------------------------------------------------- Pretraga
export async function adminSearchAction(input: unknown): Promise<ActionResult<SearchResults>> {
  const parsed = parseActionInput(z.object({ q: z.string().max(200) }).strict(), input);
  if ("error" in parsed) return parsed;
  const q = searchQuery(parsed.data.q);
  if (!q) return actionData(EMPTY_SEARCH);
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<SearchResults | null>(session, "admin_global_search", { p_q: q }, false);
  if (isActionError(result)) return result;
  const d = result.data;
  return actionData({ users: d?.users ?? [], venues: d?.venues ?? [], tickets: d?.tickets ?? [] });
}

// ---------------------------------------------------------------- Paddle
type LooseSelect = {
  select: (columns: string) => {
    eq: (column: string, value: string) => { maybeSingle: <T>() => PromiseLike<{ data: T | null; error: { code?: string } | null }> };
  };
};
type FailureRow = { event_id: string; subscription_id: string | null; customer_id: string | null; user_id: string | null; resolved_at: string | null };

export async function retryPaddleEventAction(input: unknown): Promise<ActionResult<{ outcome: string }>> {
  const parsed = parseActionInput(z.object({ eventId }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support", { stepUp: true });
  if (isActionError(session)) return session;

  const admin = createAdminClient();
  // paddle_webhook_failures is not in the generated types (service_role only table).
  const failures = (admin as unknown as { from: (table: string) => LooseSelect }).from("paddle_webhook_failures");
  const { data: row, error } = await failures
    .select("event_id, subscription_id, customer_id, user_id, resolved_at")
    .eq("event_id", parsed.data.eventId)
    .maybeSingle<FailureRow>();
  if (error) {
    console.error("[admin:paddle-retry] read failed", error.code);
    return actionError("INTERNAL_ERROR", "Čitanje događaja nije uspelo.");
  }
  if (!row || row.resolved_at) return actionError("NOT_FOUND", "Događaj nije pronađen ili je već rešen.");
  if (!row.subscription_id || !SUB_ID.test(row.subscription_id)) {
    return actionError("VALIDATION_ERROR", "Događaj nema ispravan ID pretplate. Proveri ga u Paddle-u pa ga zanemari.");
  }

  let subscription: PaddleSubscription;
  try {
    subscription = await paddleClient().get<PaddleSubscription>(`/subscriptions/${row.subscription_id}`);
  } catch {
    console.error("[admin:paddle-retry] Paddle fetch failed", { eventId: row.event_id });
    return actionError("INTERNAL_ERROR", "Paddle trenutno ne odgovara. Pokušaj ponovo za minut.");
  }

  const customUser = subscription.custom_data?.user_id;
  let userId = row.user_id ?? (typeof customUser === "string" ? customUser : null);
  if (!userId) {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("paddle_customer_id", subscription.customer_id)
      .maybeSingle<{ id: string }>();
    userId = profile?.id ?? null;
  }
  if (!userId || !UUID.test(userId)) {
    return actionError("VALIDATION_ERROR", "Ne mogu da povežem pretplatu sa nalogom (nema korisnika za ovog Paddle kupca).");
  }

  const occurredAt = new Date().toISOString();
  const payload = await buildPaddleSubscriptionPayload(subscription, occurredAt);
  const result = await applyPaddleSubscriptionEvent({
    eventId: reconcileEventId(subscription, payload),
    eventType: "subscription.updated",
    occurredAt,
    transactionId: null,
    subscription: { ...subscription, custom_data: { ...(subscription.custom_data ?? {}), user_id: userId } },
  });
  if (result.error) {
    console.error("[admin:paddle-retry] apply failed", { eventId: row.event_id });
    return actionError("INTERNAL_ERROR", "Upis pretplate nije uspeo. Pokušaj ponovo.");
  }
  if (!isSuccessfulApply(result.outcome)) {
    return actionError("VERSION_CONFLICT", `Paddle stanje nije primenjeno (${result.outcome ?? "nepoznato"}). Proveri pretplatu u Paddle-u.`);
  }

  const resolved = await rpc<null>(session, "admin_paddle_failure_resolve", {
    p_event_id: row.event_id,
    p_resolution: "retried",
    p_reason: `Ponovo obrađeno (${result.outcome})`,
  });
  if (isActionError(resolved)) return resolved;
  revalidatePath("/admin/sistem");
  revalidatePath("/admin/korisnici");
  return actionData({ outcome: result.outcome ?? "processed" });
}

export async function dismissPaddleEventAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ eventId, reason: z.string().trim().min(3, "Razlog je obavezan.").max(500) }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support", { stepUp: true });
  if (isActionError(session)) return session;
  const result = await rpc<null>(session, "admin_paddle_failure_resolve", {
    p_event_id: parsed.data.eventId,
    p_resolution: "dismissed",
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin/sistem");
  return actionData({ ok: true });
}
