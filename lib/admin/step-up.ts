/**
 * MFA / step-up helpers (pure, testable with a fake clock).
 * Mirrors public.admin_jwt_is_aal2() / admin_jwt_fresh_mfa(300) in SQL.
 */
export const STEP_UP_MAX_AGE_SECONDS = 300;

export type AmrEntry = { method?: string; timestamp?: number };

export type MfaClaims = {
  aal?: string | null;
  amr?: unknown;
};

const TOTP_METHODS = new Set(["totp", "mfa/totp"]);

export function isAal2(claims: MfaClaims | null | undefined): boolean {
  return claims?.aal === "aal2";
}

/** Latest TOTP verification time (seconds since epoch) from the `amr` claim. */
export function lastTotpAt(claims: MfaClaims | null | undefined): number | null {
  const amr = Array.isArray(claims?.amr) ? (claims?.amr as AmrEntry[]) : [];
  let latest: number | null = null;
  for (const entry of amr) {
    if (!entry || typeof entry !== "object") continue;
    if (!TOTP_METHODS.has(String(entry.method))) continue;
    const ts = Number(entry.timestamp);
    if (Number.isFinite(ts) && (latest === null || ts > latest)) latest = ts;
  }
  return latest;
}

/** Fresh aal2: a TOTP check within `maxAge` seconds (default 5 min). */
export function hasFreshMfa(
  claims: MfaClaims | null | undefined,
  nowMs: number = Date.now(),
  maxAge: number = STEP_UP_MAX_AGE_SECONDS,
): boolean {
  if (!isAal2(claims)) return false;
  const at = lastTotpAt(claims);
  if (at === null) return false;
  const age = nowMs / 1000 - at;
  return age >= -60 && age <= maxAge;
}
