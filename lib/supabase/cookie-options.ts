import type { CookieOptions } from "@supabase/ssr";

/**
 * Session cookie attributes for `createServerClient` (middleware + server).
 *
 * Accepted trade-off (SECURITY_REVIEW #3): httpOnly stays off.
 * `@supabase/ssr` `createBrowserClient` reads and refreshes the session through
 * `document.cookie`. ~20 client modules depend on it (realtime channels, offline
 * checklist/waste sync, stock, MFA enrolment and admin step-up). An httpOnly
 * cookie would break all of them; moving them behind server actions / route
 * handlers is a separate migration.
 *
 * Because XSS could read the refresh token, the damage window is kept small:
 * - Enforcing nonce CSP, SameSite=Lax, Secure in production (below / middleware).
 * - Supabase Auth (dashboard → Authentication → Sessions / JWT keys):
 *   JWT expiry 600 s (not the 3600 s default), "Detect and revoke potentially
 *   compromised refresh tokens" ON, reuse interval 10 s. A stolen refresh token
 *   that the real browser also uses gets the whole session family revoked.
 * - Password change needs a fresh recovery link or the current password
 *   (`resetPasswordAction`), so a stolen session cannot lock the owner out.
 * These Auth settings are not in the repo; re-check them after any project move.
 */
export function getSupabaseCookieOptions(): CookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  };
}

/** Same attributes as the server so browser writes do not fight a refresh. */
export function getBrowserCookieOptions(): CookieOptions {
  return getSupabaseCookieOptions();
}

/**
 * Merge Supabase-provided options with the required session attributes.
 * `remember` false ("Zapamti me" off) turns writes into browser-session
 * cookies; deletions (maxAge 0) keep their maxAge so they still clear.
 */
export function mergeSupabaseCookieOptions(options?: CookieOptions, remember = true): CookieOptions {
  const defaults = getSupabaseCookieOptions();
  const sessionOnly = !remember && (options?.maxAge ?? 1) > 0;
  return {
    ...options,
    ...(sessionOnly ? { maxAge: undefined, expires: undefined } : {}),
    path: options?.path ?? defaults.path,
    sameSite: options?.sameSite ?? defaults.sameSite,
    httpOnly: false,
    secure: process.env.NODE_ENV === "production" ? true : Boolean(options?.secure),
  };
}
