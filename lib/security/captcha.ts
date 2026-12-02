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
    console.error("[captcha] Set both NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY; CAPTCHA is off.");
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
 * Returns true when CAPTCHA is not configured.
 * Fails closed: a network error or timeout rejects the attempt.
 */
export async function verifyCaptcha(
  token: unknown,
  action: CaptchaAction,
  ip: string | null,
): Promise<boolean> {
  if (!captchaEnabled()) return true;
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
    // A token solved for another form must not be replayed here.
    if (result.action && result.action !== action) {
      console.warn("[captcha] action mismatch", result.action, action);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[captcha] siteverify failed", error instanceof Error ? error.message : "unknown");
    return false;
  }
}
