import { createAdminClient } from "@/lib/supabase/admin";
import {
  previousStripeStatus,
  stripeEventEnvelope,
  stripeSubscriptionEventTypes,
  stripeSubscriptionPayload,
  stripeTime,
  verifyStripeSignature,
} from "@/lib/billing/stripe-event";

export const runtime = "nodejs";
const MAX_EVENT_BYTES = 1024 * 1024;

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook is not configured." }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });

  if (Number(request.headers.get("content-length")) > MAX_EVENT_BYTES) {
    return Response.json({ error: "Stripe event is too large." }, { status: 413 });
  }
  let raw: Buffer;
  try {
    raw = Buffer.from(await request.arrayBuffer());
  } catch {
    return Response.json({ error: "Invalid Stripe request." }, { status: 400 });
  }
  if (raw.length > MAX_EVENT_BYTES) return Response.json({ error: "Stripe event is too large." }, { status: 413 });
  if (!verifyStripeSignature(raw, signature, secret)) {
    return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  let input: unknown;
  try {
    input = JSON.parse(raw.toString("utf8"));
  } catch {
    return Response.json({ error: "Invalid Stripe event." }, { status: 400 });
  }
  const event = stripeEventEnvelope.safeParse(input);
  if (!event.success) return Response.json({ error: "Invalid Stripe event." }, { status: 400 });
  if (!stripeSubscriptionEventTypes.has(event.data.type)) {
    return Response.json({ received: true, outcome: "ignored" });
  }

  const parsed = stripeSubscriptionPayload.safeParse(event.data.data.object);
  if (!parsed.success) return Response.json({ error: "Invalid Stripe subscription." }, { status: 400 });
  const subscription = parsed.data;
  const previous = previousStripeStatus.safeParse(event.data.data.previous_attributes);
  const item = subscription.items?.data.length === 1 ? subscription.items.data[0] : undefined;
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("apply_stripe_subscription_event", {
      p_event_id: event.data.id,
      p_type: event.data.type,
      p_occurred_at: stripeTime(event.data.created)!,
      p_customer_id: customerId,
      p_metadata_user_id: subscription.metadata?.treuplate_user_id ?? null,
      p_previous_status: previous.success ? previous.data?.status ?? null : null,
      p_subscription: {
        stripe_subscription_id: subscription.id,
        stripe_price_id: item?.price?.id ?? null,
        status: event.data.type === "customer.subscription.deleted" ? "canceled" : subscription.status,
        current_period_start: stripeTime(subscription.current_period_start ?? item?.current_period_start),
        current_period_end: stripeTime(subscription.current_period_end ?? item?.current_period_end),
        trial_end: stripeTime(subscription.trial_end),
        cancel_at_period_end: subscription.cancel_at_period_end,
      },
    });
    if (error || !data) {
      console.error("Stripe subscription update failed", error?.code);
      return Response.json({ error: "Stripe event could not be saved." }, { status: 500 });
    }
    return Response.json({ received: true, outcome: data });
  } catch {
    return Response.json({ error: "Stripe event could not be saved." }, { status: 500 });
  }
}
