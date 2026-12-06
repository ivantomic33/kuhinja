import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { planFromPriceId } from "@/lib/billing/plans";
import { normalizeBillingPlan } from "@/supabase/functions/_shared/entitlements";
import {
  readPaidAccess,
  type PaddleSubscription,
} from "@/supabase/functions/_shared/paddle";
import { isEntitledPaddleStatus } from "./paddle-status";

export type PaddleSubscriptionSnapshot = {
  id: string;
  customer_id: string;
  transaction_id?: string | null;
  status: PaddleSubscription["status"];
  canceled_at?: string | null;
  items: Array<{
    price?: { id: string } | null;
    trial_dates?: { ends_at: string } | null;
  }>;
  current_billing_period?: { starts_at: string; ends_at: string } | null;
  scheduled_change?: { action: string; effective_at: string } | null;
  custom_data?: {
    user_id?: string | null;
    treuplate_paid_access?: unknown;
  } | null;
};

type ApplyResult = {
  outcome: string | null;
  error: boolean;
};

function holdoverRank(plan: string) {
  return ({ pro: 1, business: 2 } as Record<string, number>)[normalizeBillingPlan(plan) ?? "free"] ?? 0;
}

/** Build the RPC payload shared by the webhook and reconcile paths. */
export async function buildPaddleSubscriptionPayload(
  subscription: PaddleSubscriptionSnapshot,
  occurredAt: string,
) {
  const item = subscription.items.length === 1 ? subscription.items[0] : undefined;
  const priceId = item?.price?.id ?? null;
  const plan = priceId ? planFromPriceId(priceId) : null;
  const accessSecret = process.env.PADDLE_ACCESS_SECRET;
  const holdover = accessSecret
    ? await readPaidAccess(accessSecret, subscription.id, subscription.custom_data?.treuplate_paid_access)
    : null;
  const access = plan && holdover && holdoverRank(holdover.plan) > holdoverRank(plan) ? holdover : null;
  const periodEnd = subscription.current_billing_period?.ends_at
    ?? (subscription.status === "trialing" ? item?.trial_dates?.ends_at ?? null : null);

  return {
    user_id: subscription.custom_data?.user_id ?? null,
    paddle_customer_id: subscription.customer_id,
    paddle_subscription_id: subscription.id,
    price_id: priceId,
    plan_key: plan ?? "free",
    status: subscription.status,
    current_period_start: subscription.current_billing_period?.starts_at ?? null,
    current_period_end: periodEnd,
    trial_end: item?.trial_dates?.ends_at ?? null,
    canceled_at: subscription.canceled_at
      ?? (subscription.status === "canceled" ? occurredAt : null),
    cancel_at_period_end: subscription.scheduled_change?.action === "cancel",
    paid_access_plan: access?.plan ?? null,
    paid_access_until: access?.until ?? null,
  };
}

export async function applyPaddleSubscriptionEvent(input: {
  eventId: string;
  eventType: string;
  occurredAt: string;
  transactionId?: string | null;
  subscription: PaddleSubscriptionSnapshot;
}): Promise<ApplyResult> {
  const payload = await buildPaddleSubscriptionPayload(input.subscription, input.occurredAt);
  const result = await createAdminClient().rpc("apply_paddle_subscription", {
    p_event_id: input.eventId,
    p_event_type: input.eventType,
    p_occurred_at: input.occurredAt,
    p_transaction_id: input.transactionId ?? null,
    p_subscription: payload,
  });
  return { outcome: typeof result.data === "string" ? result.data : null, error: Boolean(result.error) };
}

export function isSuccessfulApply(outcome: string | null) {
  return outcome === "processed" || outcome === "duplicate";
}

export function shouldRetryApply(outcome: string | null) {
  return outcome === "awaiting_checkout" || outcome === "unauthorized_checkout";
}

/** Content-addressed reconcile id so identical snapshots stay idempotent. */
export function reconcileEventId(
  subscription: PaddleSubscriptionSnapshot,
  payload: Awaited<ReturnType<typeof buildPaddleSubscriptionPayload>>,
) {
  // A synthetic cancellation timestamp changes on retries; real snapshot fields do not.
  const snapshot = { ...payload, canceled_at: subscription.canceled_at ?? null };
  return `reconcile_${createHash("sha256").update(JSON.stringify(snapshot)).digest("hex")}`;
}

export function isPaidEntitledSnapshot(subscription: PaddleSubscriptionSnapshot) {
  return isEntitledPaddleStatus(subscription.status);
}
