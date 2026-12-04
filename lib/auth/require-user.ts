import { redirect } from "next/navigation";
import { sessionExpired } from "@/lib/auth/session-policy";
import { getServerUser } from "@/lib/supabase/server";

/**
 * Second-layer session gate for protected App Router layouts.
 * Middleware default-denies anonymous traffic; this catches edge cases
 * (stale cookies, matcher gaps) before rendering user data.
 */
export async function requireUser() {
  const user = await getServerUser();
  // Expired sessions: middleware clears the cookies on the next full page load.
  if (!user || sessionExpired(user)) {
    redirect("/login");
  }
  return user;
}
