/**
 * Session lifetime + MFA rules shared by middleware, server and browser.
 *
 * - "Zapamti me" sets REMEMBER_COOKIE. Without it the Supabase cookies are
 *   browser-session cookies (gone when the browser closes).
 * - Every session ends SESSION_MAX_AGE_S after sign-in, remembered or not.
 *   Sign-in time comes from the signed JWT `amr` claim, so Google sign-in is
 *   covered too. shortcut: app-level cap only, a stolen refresh token still
 *   works against the Auth API; turn on Supabase "Time-box user sessions" for a
 *   hard cap.
 */
export const REMEMBER_COOKIE = "tp_remember";
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;
export const MFA_PATH = "/login/2fa";

type AmrEntry = { method?: unknown; timestamp?: unknown };

/** Unix seconds of the first sign-in step of this session, or null when unknown. */
export function sessionSignedInAt(claims: { amr?: unknown } | null | undefined): number | null {
  const amr = Array.isArray(claims?.amr) ? (claims.amr as AmrEntry[]) : [];
  const times = amr
    .map((entry) => entry?.timestamp)
    .filter((t): t is number => typeof t === "number" && Number.isFinite(t));
  return times.length ? Math.min(...times) : null;
}

export function sessionExpired(
  claims: { amr?: unknown } | null | undefined,
  nowSeconds = Date.now() / 1000,
): boolean {
  const signedInAt = sessionSignedInAt(claims);
  return signedInAt !== null && nowSeconds - signedInAt > SESSION_MAX_AGE_S;
}

/** The user has a verified second factor but this session has not used it yet. */
export function mfaPending(
  aal: unknown,
  factors: ReadonlyArray<{ status?: string }> | null | undefined,
): boolean {
  return aal !== "aal2" && Boolean(factors?.some((f) => f.status === "verified"));
}

/**
 * Locally verified claims alone prove MFA is not pending: the session is aal2, or the
 * signed `mfa_enrolled` claim (auth_hook_custom_access_token) says no factor exists.
 * False means "ask the database/Auth", not "MFA pending".
 */
export function mfaClearedByClaims(
  claims: { aal?: unknown; mfa_enrolled?: unknown } | null | undefined,
): boolean {
  return claims?.aal === "aal2" || claims?.mfa_enrolled === false;
}

/** Payload of a JWT the caller has already verified (no signature check here). */
export function decodeJwtPayload(token: string | undefined): Record<string, unknown> | null {
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}
