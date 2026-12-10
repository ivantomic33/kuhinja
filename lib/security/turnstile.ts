import "server-only";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Server-side Cloudflare Turnstile check for public forms.
 * Without TURNSTILE_SECRET_KEY it allows in development and denies in production,
 * so a missing secret can never silently switch the bot check off.
 * `action` must match the widget's `action`, so a token solved for another form
 * does not pass. Hostname is limited by the widget's domain list in Cloudflare.
 */
export async function verifyTurnstile(token: unknown, ip: string | null, action: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") console.error("[turnstile] TURNSTILE_SECRET_KEY is missing; denied");
    return process.env.NODE_ENV !== "production";
  }
  // Cloudflare documents 2048 characters as the maximum token length.
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(3000) });
    const data = (await res.json()) as { success?: unknown; action?: unknown };
    return data.success === true && data.action === action;
  } catch (error) {
    console.error("[turnstile]", error instanceof Error ? error.message : "verify failed");
    return false;
  }
}
