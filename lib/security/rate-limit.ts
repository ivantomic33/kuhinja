import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type RateLimitRule = {
  /** `^[a-z_:]{1,40}$` — checked again by the RPC. */
  bucket: string;
  limit: number;
  windowSeconds: number;
};

/**
 * Limits for the password auth server actions. Supabase Auth only sees the
 * server's IP for these calls, so the app has to count per client itself.
 * Email buckets stop credential stuffing / mail bombing of one address;
 * IP buckets stop one client from spraying many addresses. A whole kitchen
 * often shares one IP, so the IP limits stay generous.
 */
export const AUTH_RATE_LIMITS = {
  loginIp: { bucket: "login:ip", limit: 30, windowSeconds: 600 },
  loginEmail: { bucket: "login:email", limit: 10, windowSeconds: 900 },
  registerIp: { bucket: "register:ip", limit: 10, windowSeconds: 3600 },
  registerEmail: { bucket: "register:email", limit: 3, windowSeconds: 3600 },
  forgotIp: { bucket: "forgot:ip", limit: 10, windowSeconds: 900 },
  forgotEmail: { bucket: "forgot:email", limit: 3, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitRule>;

/**
 * On-demand Paddle reconcile (entitlements route, success page, checkout) per user.
 * Only counted when Paddle would actually be called. The success page polls every
 * ~2 s right after checkout, so this allows that burst but stops a scripted loop
 * from burning the account-wide Paddle API quota. The webhook stays the primary source.
 */
export const PADDLE_SYNC_LIMIT: RateLimitRule = { bucket: "paddle_sync:user", limit: 20, windowSeconds: 600 };

/**
 * Keyed hash so the table never holds raw IPs or emails, and a leaked table
 * cannot be reversed with a plain SHA-256 dictionary of email addresses.
 */
export function rateLimitKey(bucket: string, value: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "rate-limit";
  return createHmac("sha256", secret).update(`${bucket}\n${value}`).digest("hex");
}

/**
 * Counts one hit for `value` and returns false once the rule's limit for the
 * current window is exceeded. A null value (no IP known) is never limited.
 *
 * Fails open on infrastructure errors (missing migration, DB outage): the
 * CAPTCHA still applies, and a rate limiter outage must not lock every user
 * out of sign-in.
 */
export async function hitRateLimit(rule: RateLimitRule, value: string | null): Promise<boolean> {
  if (!value) return true;
  try {
    const { data, error } = await createAdminClient().rpc("auth_rate_limit_hit", {
      p_bucket: rule.bucket,
      p_key_hash: rateLimitKey(rule.bucket, value),
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });
    if (error) {
      console.error("[rate-limit]", rule.bucket, error.code, error.message);
      return true;
    }
    return data !== false;
  } catch (error) {
    console.error("[rate-limit]", rule.bucket, error instanceof Error ? error.message : "unknown");
    return true;
  }
}

/** Normalised email used as a rate-limit key (case and spaces ignored). */
export function emailKey(email: string): string {
  return email.trim().toLowerCase();
}
