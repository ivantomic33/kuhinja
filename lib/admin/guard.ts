import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isAdminRole, roleAtLeast, type AdminRole } from "@/lib/admin/roles";
import { hasFreshMfa, isAal2, type MfaClaims } from "@/lib/admin/step-up";
import { actionError, type ActionError } from "@/lib/server/action";
import { createClient } from "@/lib/supabase/server";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

export type AdminSession = {
  userId: string;
  role: AdminRole;
  name: string;
  email: string | null;
  claims: MfaClaims;
  supabase: ServerSupabase;
};

export type AdminIdentity =
  | { state: "anonymous" }
  | { state: "not_admin"; userId: string }
  | { state: "needs_mfa"; userId: string; role: AdminRole; name: string; email: string | null; supabase: ServerSupabase }
  | ({ state: "ok" } & AdminSession);

/**
 * Who is calling the admin surface. Identity comes from verified JWT claims
 * (getClaims), the role from the definer RPC admin_me() (app_admins row,
 * suspended admins have no role). Never from the client.
 */
export const getAdminIdentity = cache(async (): Promise<AdminIdentity> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims as (MfaClaims & { sub?: string; role?: string }) | undefined;
  if (error || !claims?.sub || claims.role !== "authenticated") return { state: "anonymous" };

  const { data: me, error: meError } = await supabase.rpc("admin_me");
  const raw = (me ?? {}) as { role?: unknown; name?: unknown; email?: unknown };
  if (meError || !isAdminRole(raw.role)) {
    if (meError && meError.code !== "PGRST202") console.error("[admin:me]", meError.code, meError.message);
    return { state: "not_admin", userId: claims.sub };
  }
  const base = {
    userId: claims.sub,
    role: raw.role,
    name: typeof raw.name === "string" && raw.name ? raw.name : "Admin",
    email: typeof raw.email === "string" ? raw.email : null,
    supabase,
  };
  if (!isAal2(claims)) return { state: "needs_mfa", ...base };
  return { state: "ok", ...base, claims };
});

/**
 * Layout/page gate. Non-admins get the kitchen dashboard (no hint that the
 * panel exists), anonymous users the login page, admins without aal2 the
 * enrollment/verification page.
 */
export async function requireAdminPage(nextPath = "/admin"): Promise<AdminSession> {
  const identity = await getAdminIdentity();
  if (identity.state === "anonymous") redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (identity.state === "not_admin") redirect("/dashboard");
  if (identity.state === "needs_mfa") redirect("/admin/2fa");
  return identity;
}

/** Server action gate: role + aal2 (+ fresh TOTP within 5 min when `stepUp`). */
export async function requireAdminAction(
  min: AdminRole,
  options: { stepUp?: boolean } = {},
): Promise<AdminSession | ActionError> {
  const identity = await getAdminIdentity();
  if (identity.state === "anonymous") return actionError("UNAUTHORIZED", "Prijavi se ponovo.");
  if (identity.state === "not_admin") return actionError("FORBIDDEN", "Nemaš pristup.");
  if (identity.state === "needs_mfa") return actionError("FORBIDDEN", "Uključi dvofaktorsku potvrdu (2FA).");
  if (!roleAtLeast(identity.role, min)) return actionError("FORBIDDEN", "Tvoja uloga ne može ovo da uradi.");
  if (options.stepUp && !hasFreshMfa(identity.claims)) {
    return actionError("STEP_UP_REQUIRED", "Potvrdi kod iz aplikacije za 2FA pa ponovi.");
  }
  return identity;
}

/** IP + user agent for the audit row (first X-Forwarded-For hop, as set by Vercel). */
export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip")?.trim() || null;
  const userAgent = h.get("user-agent")?.slice(0, 300) ?? null;
  return { ip: ip && /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : null, userAgent };
}
