import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const signatureWindow = 300;
const sha256Hex = /^[a-f0-9]{64}$/i;

export function verifyStripeSignature(body: Buffer, header: string, secret: string): boolean {
  if (header.length > 4096) return false;
  const fields = header.split(",").map((field) => field.trim());
  const timestamps = fields.filter((field) => field.startsWith("t="));
  if (timestamps.length !== 1) return false;
  const timestamp = timestamps[0].slice(2);
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > signatureWindow) return false;

  const digest = createHmac("sha256", secret).update(timestamp).update(".").update(body).digest();
  return fields.some((field) => {
    if (!field.startsWith("v1=")) return false;
    const signature = field.slice(3);
    return sha256Hex.test(signature) && timingSafeEqual(digest, Buffer.from(signature, "hex"));
  });
}

export const stripeSubscriptionStatus = z.enum([
  "trialing", "active", "past_due", "canceled", "unpaid", "incomplete", "incomplete_expired", "paused",
]);

export const stripeEventEnvelope = z.object({
  id: z.string().regex(/^evt_[A-Za-z0-9_]{1,120}$/),
  type: z.string().min(1).max(120),
  created: z.number().int().positive().max(253402300799),
  data: z.object({ object: z.unknown(), previous_attributes: z.unknown().optional() }),
});

export const stripeSubscriptionEventTypes = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

const stripeUnixTime = z.number().int().positive().max(253402300799).nullish();
const stripeCustomerId = z.string().regex(/^cus_[A-Za-z0-9_]{1,120}$/);
const stripeItem = z.object({
  price: z.object({ id: z.string().regex(/^price_[A-Za-z0-9_]{1,120}$/) }).optional(),
  current_period_start: stripeUnixTime,
  current_period_end: stripeUnixTime,
});

export const stripeSubscriptionPayload = z.object({
  id: z.string().regex(/^sub_[A-Za-z0-9_]{1,120}$/),
  object: z.literal("subscription"),
  customer: z.union([stripeCustomerId, z.object({ id: stripeCustomerId })]),
  status: stripeSubscriptionStatus,
  metadata: z.object({ treuplate_user_id: z.string().uuid().optional() }).optional(),
  cancel_at_period_end: z.boolean().default(false),
  trial_end: stripeUnixTime,
  current_period_start: stripeUnixTime,
  current_period_end: stripeUnixTime,
  items: z.object({ data: z.array(stripeItem).max(100) }).optional(),
});

export const previousStripeStatus = z.object({ status: stripeSubscriptionStatus }).optional();

export function stripeTime(value: number | null | undefined): string | null {
  return value == null ? null : new Date(value * 1000).toISOString();
}
