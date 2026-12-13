import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getRequestGate } from "@/lib/admin/gate";
import { getPublicSettings } from "@/lib/admin/settings";
import { authOrigin } from "@/lib/auth/origin";
import { recordLoginEvent } from "@/lib/auth/login-events";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { persistPendingLegalConsent } from "@/lib/legal/consent";
import { createClient } from "@/lib/supabase/server";

type Rpc = { rpc: (fn: string, args: object) => Promise<{ error: { message?: string } | null }> };

/**
 * Fallback for the first venue (handle_new_user normally creates it). Clients can
 * no longer insert venues; ensure_default_venue returns the existing one or creates
 * it inside the plan's venue limit. No service_role key.
 */
async function ensureVenueForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  venueName?: string | null,
) {
  try {
    // ensure_default_venue is not in the generated types.
    const { error } = await (supabase as unknown as Rpc).rpc("ensure_default_venue", {
      p_name: (typeof venueName === "string" && venueName.trim()) || "Moj lokal",
    });
    if (error) console.error("Failed to ensure venue after auth callback:", error.message);
  } catch (err) {
    console.error("Failed to ensure venue after auth callback:", err);
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = authOrigin(request.headers, request.nextUrl.origin);
  const code = z.string().trim().min(1).max(512).safeParse(searchParams.get("code")).data;
  const redirectPath = z.string().max(500).safeParse(searchParams.get("next")).data;
  const next = safeRedirectPath(redirectPath ?? null);
  const login = new URL("/login", origin);
  if (!["/dashboard", "/login", "/register", "/reset-password"].includes(next.split("?")[0])) {
    login.searchParams.set("next", next);
  }

  // Recovery emails carry a token_hash (works in any browser); PKCE `code` needs
  // the verifier cookie from the browser that requested the email.
  const tokenHash = z.string().trim().min(1).max(512).safeParse(searchParams.get("token_hash")).data;
  const isRecovery = searchParams.get("type") === "recovery";

  if (code || (tokenHash && isRecovery)) {
    const supabase = await createClient();
    const { data, error } = tokenHash && isRecovery
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
      : await supabase.auth.exchangeCodeForSession(code!);

    // The exchange response comes from Auth and supplies the verified user.
    const user = data.user;
    if (!error && user) {
      // Admin panel switches (app layer; the Auth hook enforces it at GoTrue too).
      // Recovery links keep working only while sign-in is on.
      const gate = await getRequestGate(supabase);
      const settings = await getPublicSettings();
      if (gate.suspended || (!settings.loginEnabled && !gate.isAdmin)) {
        await supabase.auth.signOut({ scope: "local" });
        login.searchParams.delete("next");
        login.searchParams.set("blocked", gate.suspended ? "suspended" : "login");
        return NextResponse.redirect(login);
      }

      if (!(await persistPendingLegalConsent(supabase, user))) {
        if (next === "/reset-password") {
          return NextResponse.redirect(`${origin}${next}`);
        }
        await supabase.auth.signOut({ scope: "local" });
        login.searchParams.set("consent", "retry");
        return NextResponse.redirect(login);
      }

      const meta = user.user_metadata ?? {};
      const venueName =
        (meta.venue_name as string | undefined) ||
        (meta.full_name as string | undefined) ||
        (meta.name as string | undefined) ||
        user.email?.split("@")[0];

      // Email/password signup already inserts a venue; OAuth users may not have one.
      // The RPC takes the owner from auth.uid() (user JWT, no service_role).
      await ensureVenueForUser(supabase, venueName);
      await recordLoginEvent(supabase, request.headers);

      // Email confirmation links land on /login — send confirmed users home instead.
      const destination =
        next === "/login" || next === "/register" ? "/dashboard" : next;

      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  // Expired or already-used reset link: let the user request a new one.
  if (next === "/reset-password") {
    return NextResponse.redirect(new URL("/forgot-password", origin));
  }
  if (searchParams.has("code") || searchParams.has("error") || searchParams.has("error_code")) {
    login.searchParams.set("callback", "retry");
  }
  return NextResponse.redirect(login);
}
