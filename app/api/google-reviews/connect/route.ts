import { NextResponse, type NextRequest } from "next/server";
import { authOrigin } from "@/lib/auth/origin";
import { buildAuthUrl } from "@/lib/reviews/google";
import { googleOAuthConfig } from "@/lib/reviews/google-server";
import { newState, STATE_COOKIE, STATE_COOKIE_PATH, STATE_MAX_AGE } from "@/lib/reviews/oauth-state";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Menadžer+ pokreće povezivanje Google Business Profile naloga. */
export async function GET(request: NextRequest) {
  const origin = authOrigin(request.headers, request.nextUrl.origin);
  const back = (error: string) => NextResponse.redirect(new URL(`/recenzije?error=${error}`, origin), 303);

  const member = await requireWorkspaceMember("manager");
  if ("error" in member) {
    return member.error.code === "UNAUTHORIZED"
      ? NextResponse.redirect(new URL("/login", origin), 303)
      : back("forbidden");
  }
  const { data: allowed } = await member.supabase.rpc("workspace_has_feature", {
    p_workspace_id: member.workspaceId,
    p_feature: "reviewAlerts",
  });
  if (allowed !== true) return back("plan");

  const config = googleOAuthConfig();
  if (!config) return back("config");

  const state = newState();
  const response = NextResponse.redirect(buildAuthUrl({
    clientId: config.clientId,
    redirectUri: `${origin}/api/google-reviews/callback`,
    state,
  }), 303);
  response.cookies.set(STATE_COOKIE, `${state}.${member.workspaceId}`, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: STATE_MAX_AGE,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
