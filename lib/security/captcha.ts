import "server-only";
import type { CaptchaAction } from "@/lib/security/captcha-config";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2048;

let warnedHalfConfigured = false;

/** True when Turnstile is fully configured (site key + secret). */
export function captchaEnabled(): boolean {
  const site = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  const secret = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  if (site !== secret && !warnedHalfConfigured) {
    warnedHalfConfigured = true;
    console.error("[captcha] Set both NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY; CAPTCHA is not configured.");
  }
  return site && secret;
}

type SiteverifyResponse = {
  success?: boolean;
  action?: string;
  "error-codes"?: string[];
};

/**
 * Server-side Turnstile check. Tokens are single-use, so this is the only
 * place a token is redeemed (Supabase's own CAPTCHA setting must stay OFF).
 * Unconfigured: allowed in development, refused in production.
 * Fails closed: a network error or timeout rejects the attempt.
 */
export async function verifyCaptcha(
  token: unknown,
  action: CaptchaAction,
  ip: string | null,
): Promise<boolean> {
  if (!captchaEnabled()) {
    if (process.env.NODE_ENV !== "production") return true;
    console.error("[captcha] Turnstile keys missing in production; auth attempt refused.");
    return false;
  }
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return false;

  const body = new URLSearchParams({
    secret: process.env.TURNSTILE_SECRET_KEY!.trim(),
    response: token,
  });
  if (ip) body.set("remoteip", ip);

  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error("[captcha] siteverify HTTP", response.status);
      return false;
    }
    const result = (await response.json()) as SiteverifyResponse;
    if (result.success !== true) {
      console.warn("[captcha] rejected", result["error-codes"]?.join(",") ?? "unknown");
      return false;
    }
    // A token solved for another form (or with no action) must not be replayed here.
    // Cloudflare's always-pass test secret returns no real action; dev only.
    const testSecret = process.env.NODE_ENV !== "production" && process.env.TURNSTILE_SECRET_KEY!.trim().startsWith("1x0000");
    if (result.action !== action && !testSecret) {
      console.warn("[captcha] action mismatch", result.action, action);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[captcha] siteverify failed", error instanceof Error ? error.message : "unknown");
    return false;
  }
}
