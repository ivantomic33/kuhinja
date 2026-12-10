import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type RateLimitRule = {
  /** `^[a-z_:]{1,40}$` — checked again by the RPC. */
  bucket: string;
  limit: number;
  windowSeconds: number;
  /** Deny when the limiter itself fails (auth rules). Default: allow. */
  failClosed?: boolean;
};

/**
 * Limits for the password auth server actions. Supabase Auth only sees the
 * server's IP for these calls, so the app has to count per client itself.
 * Email buckets stop credential stuffing / mail bombing of one address;
 * IP buckets stop one client from spraying many addresses. A whole kitchen
 * often shares one IP, so the IP limits stay generous.
 */
export const AUTH_RATE_LIMITS = {
  loginIp: { bucket: "login:ip", limit: 30, windowSeconds: 600, failClosed: true },
  loginEmail: { bucket: "login:email", limit: 10, windowSeconds: 900, failClosed: true },
  passwordChangeUser: { bucket: "pwchange:user", limit: 5, windowSeconds: 900, failClosed: true },
  registerIp: { bucket: "register:ip", limit: 10, windowSeconds: 3600, failClosed: true },
  registerEmail: { bucket: "register:email", limit: 3, windowSeconds: 3600, failClosed: true },
  forgotIp: { bucket: "forgot:ip", limit: 10, windowSeconds: 900, failClosed: true },
  forgotEmail: { bucket: "forgot:email", limit: 3, windowSeconds: 3600, failClosed: true },
} as const satisfies Record<string, RateLimitRule>;

/**
 * On-demand Paddle reconcile (entitlements route, success page, checkout) per user.
 * Only counted when Paddle would actually be called. The success page polls every
 * ~2 s right after checkout, so this allows that burst but stops a scripted loop
 * from burning the account-wide Paddle API quota. The webhook stays the primary source.
 */
export const PADDLE_SYNC_LIMIT: RateLimitRule = { bucket: "paddle_sync:user", limit: 20, windowSeconds: 600 };

/**
 * PDF/XLSX/CSV exports and file parsers per user. They are CPU-heavy, so a
 * scripted loop must not tie up the functions; normal use stays far below.
 */
export const EXPORT_USER_LIMIT: RateLimitRule = { bucket: "export:user", limit: 30, windowSeconds: 600, failClosed: true };

/**
 * Keyed hash so the table never holds raw IPs or emails, and a leaked table
 * cannot be reversed with a plain SHA-256 dictionary of email addresses.
 */
export function rateLimitKey(bucket: string, value: string): string {
  // Dedicated key: no public fallback, and rotating the service-role key must not reset buckets.
  const secret = process.env.RATE_LIMIT_HMAC_KEY?.trim();
  if (!secret || secret.length < 32) throw new Error("RATE_LIMIT_HMAC_KEY is missing or shorter than 32 characters");
  return createHmac("sha256", secret).update(`${bucket}\n${value}`).digest("hex");
}

/**
 * Counts one hit for `value` and returns false once the rule's limit for the
 * current window is exceeded. A null value (no trusted IP) shares one bucket.
 *
 * On infrastructure errors (missing key, migration, DB outage) `failClosed`
 * rules deny, so brute force never falls back to Supabase's limits alone;
 * other rules allow.
 */
export async function hitRateLimit(rule: RateLimitRule, value: string | null): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("auth_rate_limit_hit", {
      p_bucket: rule.bucket,
      p_key_hash: rateLimitKey(rule.bucket, value ?? "unknown"),
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });
    if (error) {
      console.error("[rate-limit]", rule.bucket, error.code, error.message, rule.failClosed ? "denied" : "allowed");
      return !rule.failClosed;
    }
    return data !== false;
  } catch (error) {
    console.error("[rate-limit]", rule.bucket, error instanceof Error ? error.message : "unknown", rule.failClosed ? "denied" : "allowed");
    return !rule.failClosed;
  }
}

/** Normalised email used as a rate-limit key (case and spaces ignored). */
export function emailKey(email: string): string {
  return email.trim().toLowerCase();
}
