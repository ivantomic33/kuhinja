import { z } from "zod";
import {
  applyPaddleSubscriptionEvent,
  isSuccessfulApply,
  shouldRetryApply,
} from "@/lib/billing/apply-paddle-snapshot";
import { getPaddleConfig, paddleId } from "@/lib/paddle/config";
import { paddleSdk } from "@/lib/paddle/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { readBodyText, RequestBodyTooLarge, uploadTooLarge } from "@/lib/security/body-size";

export const runtime = "nodejs";

// Paddle notifications are a few kB; refuse anything larger before verifying.
const MAX_WEBHOOK_BYTES = 256 * 1024;

const lifecycleEvents = new Set([
  "subscription.created", "subscription.updated", "subscription.activated",
  "subscription.trialing", "subscription.canceled", "subscription.past_due",
  "subscription.paused", "subscription.resumed",
]);
const timestamp = z.string().datetime({ offset: true });
const envelope = z.object({
  event_id: z.union([paddleId("evt"), paddleId("ntfsimevt")]),
  event_type: z.string(),
  occurred_at: timestamp,
  data: z.unknown(),
});
const subscriptionSchema = z.object({
  id: paddleId("sub"),
  customer_id: paddleId("ctm"),
  transaction_id: paddleId("txn").nullish(),
  status: z.enum(["trialing", "active", "past_due", "paused", "canceled"]),
  canceled_at: timestamp.nullish(),
  items: z.array(z.object({
    price: z.object({ id: paddleId("pri") }).nullish(),
    trial_dates: z.object({ ends_at: timestamp }).nullish(),
  })),
  current_billing_period: z.object({ starts_at: timestamp, ends_at: timestamp }).nullish(),
  scheduled_change: z.object({ action: z.string(), effective_at: timestamp }).nullish(),
  custom_data: z.object({
    user_id: z.string().uuid().nullish(),
    treuplate_paid_access: z.unknown().optional(),
  }).nullish(),
});

type LooseRpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ error: { code?: string } | null }>;
function looseRpc(): LooseRpc {
  const admin = createAdminClient();
  return admin.rpc.bind(admin) as unknown as LooseRpc;
}

type FailureInfo = { eventId: string; eventType: string; occurredAt: string; data: unknown };

function stringField(data: unknown, key: string): string | null {
  if (!data || typeof data !== "object") return null;
  const value = (data as Record<string, unknown>)[key];
  return typeof value === "string" && value.length <= 64 ? value : null;
}

/**
 * Remember a lifecycle event we could not apply so staff can retry it from
 * /admin/sistem. Best effort: never changes the response Paddle receives.
 */
async function recordFailure(info: FailureInfo, reason: string) {
  try {
    const customData = info.data && typeof info.data === "object" ? (info.data as Record<string, unknown>).custom_data : null;
    const userId = stringField(customData, "user_id");
    const { error } = await looseRpc()("paddle_webhook_failure_record", {
      p_event_id: info.eventId,
      p_event_type: info.eventType,
      p_occurred_at: info.occurredAt,
      p_subscription_id: stringField(info.data, "id"),
      p_customer_id: stringField(info.data, "customer_id"),
      p_user_id: userId && z.string().uuid().safeParse(userId).success ? userId : null,
      p_reason: reason,
    });
    if (error) console.error("Paddle failure record failed", { eventId: info.eventId, code: error.code });
  } catch {
    console.error("Paddle failure record failed", { eventId: info.eventId });
  }
}

async function clearFailure(eventId: string) {
  try {
    await looseRpc()("paddle_webhook_failure_clear", { p_event_id: eventId });
  } catch {
    // Best effort; a stale row can still be dismissed by staff.
  }
}

export async function POST(request: Request) {
  const signature = request.headers.get("paddle-signature");
  if (!signature) return new Response(null, { status: 400 });
  if (uploadTooLarge(request, MAX_WEBHOOK_BYTES)) {
    void request.body?.cancel().catch(() => undefined);
    return new Response(null, { status: 413 });
  }

  let config: ReturnType<typeof getPaddleConfig>;
  try {
    config = getPaddleConfig();
  } catch {
    return new Response(null, { status: 503 });
  }

  let parsed: ReturnType<typeof envelope.safeParse>;
  try {
    const raw = await readBodyText(request, MAX_WEBHOOK_BYTES);
    const verified = await paddleSdk().webhooks.isSignatureValid(raw, config.PADDLE_WEBHOOK_SECRET, signature);
    if (!verified) return new Response(null, { status: 400 });
    parsed = envelope.safeParse(JSON.parse(raw));
  } catch (error) {
    return new Response(null, { status: error instanceof RequestBodyTooLarge ? 413 : 400 });
  }

  if (!parsed.success) return new Response(null, { status: 400 });
  const { event_id, event_type, occurred_at, data } = parsed.data;
  // The simulator can confirm delivery without applying synthetic subscriptions.
  if (event_id.startsWith("ntfsimevt_")) {
    return config.NEXT_PUBLIC_PADDLE_ENVIRONMENT === "sandbox"
      ? new Response("ok")
      : new Response(null, { status: 400 });
  }
  // Paddle subscription events carry the canonical snapshot. A transaction
  // failure alone does not establish the linked subscription's status.
  if (!lifecycleEvents.has(event_type)) return new Response("ok");

  const failure: FailureInfo = { eventId: event_id, eventType: event_type, occurredAt: occurred_at, data };
  const checked = subscriptionSchema.safeParse(data);
  if (!checked.success) {
    await recordFailure(failure, "invalid_payload");
    return new Response(null, { status: 400 });
  }
  const subscription = checked.data;

  try {
    // Active and trialing both grant paid entitlements once applied. The RPC
    // accepts first inserts for those statuses even when checkout authorization
    // is missing or stale, as long as profiles.paddle_customer_id matches.
    const result = await applyPaddleSubscriptionEvent({
      eventId: event_id,
      eventType: event_type,
      occurredAt: occurred_at,
      transactionId: event_type === "subscription.created" ? subscription.transaction_id ?? null : null,
      subscription,
    });
    if (result.error) throw new Error("Database write failed");
    if (shouldRetryApply(result.outcome)) {
      // Checkout may still be committing the server's transaction authorization.
      await recordFailure(failure, result.outcome ?? "awaiting_checkout");
      return new Response(null, { status: 503 });
    }
    if (isSuccessfulApply(result.outcome)) await clearFailure(event_id);
    return new Response("ok");
  } catch {
    console.error("Paddle webhook processing failed", { eventId: event_id, eventType: event_type });
    await recordFailure(failure, "error");
    return new Response(null, { status: 500 });
  }
}
