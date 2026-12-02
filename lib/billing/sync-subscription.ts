import "server-only";
import {
  applyPaddleSubscriptionEvent,
  buildPaddleSubscriptionPayload,
  isSuccessfulApply,
  reconcileEventId,
} from "@/lib/billing/apply-paddle-snapshot";
import { paddleClient } from "@/lib/billing/paddle-server";
import { isEntitledPaddleStatus } from "@/lib/billing/paddle-status";
import { hitRateLimit, PADDLE_SYNC_LIMIT } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { customerSubscriptions } from "@/supabase/functions/_shared/paddle-checkout";

/**
 * If the profile already has a Paddle customer and Paddle reports an active or
 * trialing subscription that is missing locally, upsert it immediately.
 * Does not depend on paddle_checkout_authorizations.
 */
export async function syncPaddleSubscriptionForUser(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("paddle_customer_id")
    .eq("id", userId)
    .maybeSingle();
  if (profileError || !profile?.paddle_customer_id) return false;

  const customerId = profile.paddle_customer_id;
  const { data: localEntitled } = await admin
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("paddle_customer_id", customerId)
    .in("status", ["active", "trialing"])
    .limit(1)
    .maybeSingle();
  if (localEntitled) return true;

  // Throttle outbound Paddle calls per user (see PADDLE_SYNC_LIMIT).
  if (!(await hitRateLimit(PADDLE_SYNC_LIMIT, userId))) return false;

  const api = paddleClient();
  let synced = false;
  const occurredAt = new Date().toISOString();

  for await (const subscription of customerSubscriptions(api, customerId)) {
    if (subscription.customer_id !== customerId) continue;
    if (!isEntitledPaddleStatus(subscription.status)) continue;

    const payload = await buildPaddleSubscriptionPayload(subscription, occurredAt);
    if (!payload.price_id || payload.plan_key === "free") continue;

    const result = await applyPaddleSubscriptionEvent({
      eventId: reconcileEventId(subscription, payload),
      eventType: "subscription.updated",
      occurredAt,
      transactionId: null,
      subscription: {
        ...subscription,
        custom_data: {
          ...(subscription.custom_data ?? {}),
          user_id: userId,
        },
      },
    });

    if (result.error) {
      console.error("Paddle subscription reconcile failed", {
        userId,
        subscriptionId: subscription.id,
      });
      continue;
    }
    if (isSuccessfulApply(result.outcome)) synced = true;
  }

  return synced;
}
