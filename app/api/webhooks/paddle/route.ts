import { z } from "zod";
import {
  applyPaddleSubscriptionEvent,
  shouldRetryApply,
} from "@/lib/billing/apply-paddle-snapshot";
import { getPaddleConfig, paddleId } from "@/lib/paddle/config";
import { paddleSdk } from "@/lib/paddle/sdk";

export const runtime = "nodejs";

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

export async function POST(request: Request) {
  const signature = request.headers.get("paddle-signature");
  if (!signature) return new Response(null, { status: 400 });

  let config: ReturnType<typeof getPaddleConfig>;
  try {
    config = getPaddleConfig();
  } catch {
    return new Response(null, { status: 503 });
  }

  let parsed: ReturnType<typeof envelope.safeParse>;
  try {
    const raw = await request.text();
    const verified = await paddleSdk().webhooks.isSignatureValid(raw, config.PADDLE_WEBHOOK_SECRET, signature);
    if (!verified) return new Response(null, { status: 400 });
    parsed = envelope.safeParse(JSON.parse(raw));
  } catch {
    return new Response(null, { status: 400 });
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

  const checked = subscriptionSchema.safeParse(data);
  if (!checked.success) return new Response(null, { status: 400 });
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
      return new Response(null, { status: 503 });
    }
    return new Response("ok");
  } catch {
    console.error("Paddle webhook processing failed", { eventId: event_id, eventType: event_type });
    return new Response(null, { status: 500 });
  }
}
