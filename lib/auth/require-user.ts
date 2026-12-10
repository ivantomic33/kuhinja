import { cache } from "react";
import { redirect } from "next/navigation";
import { MFA_PATH, mfaClearedByClaims, sessionExpired } from "@/lib/auth/session-policy";
import { createClient, getServerUser } from "@/lib/supabase/server";

/** One DB check per request; only reached when the claims cannot settle MFA. */
const mfaSatisfied = cache(async () => {
  const supabase = await createClient();
  // mfa_satisfied is not in the generated types.
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string) => Promise<{ data: unknown; error: unknown }>;
  }).rpc("mfa_satisfied");
  // Throw instead of redirecting: /login/2fa bounces a non-pending user back here (loop).
  if (error) throw new Error("mfa_satisfied check failed");
  return data === true;
});

/**
 * Second-layer session gate for protected App Router layouts.
 * Middleware default-denies anonymous traffic; this catches edge cases
 * (stale cookies, matcher gaps) before rendering user data.
 * Never call it from the /login/2fa page itself (redirect loop).
 */
export async function requireUser() {
  const user = await getServerUser();
  // Expired sessions: middleware clears the cookies on the next full page load.
  if (!user || sessionExpired(user)) {
    redirect("/login");
  }
  // aal2 and users without a factor pay no extra call.
  if (!mfaClearedByClaims(user) && !(await mfaSatisfied())) {
    redirect(MFA_PATH);
  }
  return user;
}
