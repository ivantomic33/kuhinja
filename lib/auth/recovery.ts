import type { SupabaseClient } from "@supabase/supabase-js";

/** A recovery/OTP link sign-in counts for password reset only this long. */
export const RECOVERY_WINDOW_SECONDS = 15 * 60;

type AmrClaim = { method?: unknown; timestamp?: unknown } | string;

/**
 * True when the verified JWT's `amr` has a `recovery` or `otp` entry from the
 * last RECOVERY_WINDOW_SECONDS. The string-only amr format has no timestamp,
 * so it never counts (fails closed: the user enters the current password).
 */
export function hasFreshRecoveryAmr(amr: unknown, nowSeconds = Date.now() / 1000): boolean {
  if (!Array.isArray(amr)) return false;
  return (amr as AmrClaim[]).some(
    (entry) =>
      typeof entry === "object" &&
      entry !== null &&
      (entry.method === "recovery" || entry.method === "otp") &&
      typeof entry.timestamp === "number" &&
      nowSeconds - entry.timestamp <= RECOVERY_WINDOW_SECONDS,
  );
}

/** getClaims() verifies the JWT signature, so the amr claim can be trusted. */
export async function isFreshRecoverySession(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return false;
  return hasFreshRecoveryAmr(data.claims.amr);
}
