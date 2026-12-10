import { requireApiUser, withApiErrors } from "@/lib/server/api";
import { NextResponse, type NextRequest } from "next/server";
import { authOrigin } from "@/lib/auth/origin";
import { GOOGLE_REVIEWS_SCOPE } from "@/lib/reviews/google";
import {
  CONNECTION_COLUMNS,
  exchangeCode,
  GoogleApiError,
  googleEmail,
  listLocations,
  reviewsAdmin,
  revokeToken,
  sealToken,
  syncConnection,
  type ConnectionRow,
} from "@/lib/reviews/google-server";
import { readState, STATE_COOKIE, STATE_COOKIE_PATH } from "@/lib/reviews/oauth-state";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleGET(request: NextRequest) {
  const origin = authOrigin(request.headers, request.nextUrl.origin);
  const params = request.nextUrl.searchParams;
  const finish = (query: string) => {
    const response = NextResponse.redirect(new URL(`/recenzije?${query}`, origin), 303);
    response.cookies.set(STATE_COOKIE, "", { path: STATE_COOKIE_PATH, maxAge: 0 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  };

  const workspaceId = readState(request.cookies.get(STATE_COOKIE)?.value, params.get("state"));
  if (!workspaceId) return finish("error=state");
  if (params.get("error")) return finish("error=denied");
  const code = params.get("code");
  if (!code || code.length > 2048) return finish("error=state");
  if (!(params.get("scope") ?? "").split(" ").includes(GOOGLE_REVIEWS_SCOPE)) return finish("error=scope");

  // Ponovna provera: korisnik je i dalje menadžer+ upravo tog workspace-a.
  // Browser navigation: always redirect (and clear the state cookie), never return raw JSON.
  const auth = await requireApiUser();
  if ("error" in auth) return finish(auth.error.code === "RATE_LIMITED" ? "error=rate" : "error=forbidden");
  const member = await requireWorkspaceMember("manager", workspaceId, auth);
  if ("error" in member || member.workspaceId !== workspaceId) return finish("error=forbidden");

  try {
    const tokens = await exchangeCode(code, `${origin}/api/google-reviews/callback`);
    const refreshToken = tokens.refresh_token;
    if (!refreshToken) return finish("error=token");

    const [email, locations] = await Promise.all([
      googleEmail(tokens.access_token),
      listLocations(tokens.access_token),
    ]);
    if (locations.length === 0) {
      await revokeToken(refreshToken);
      return finish("error=no_location");
    }
    const single = locations.length === 1 ? locations[0]! : null;
    const now = new Date().toISOString();
    const admin = reviewsAdmin();

    // Ponovno povezivanje zamenjuje staru vezu; connected_at se pomera, pa stare
    // recenzije ne pale upozorenja.
    const { data: saved, error } = await admin
      .from("google_connections")
      .upsert({
        workspace_id: workspaceId,
        connected_by: member.user.id,
        google_email: email,
        status: single ? "active" : "pick_location",
        location_name: single?.name ?? null,
        location_title: single?.title ?? null,
        locations: single ? [] : locations,
        token_ciphertext: sealToken(refreshToken, workspaceId),
        connected_at: now,
        last_sync_at: null,
        last_error: null,
        updated_at: now,
      }, { onConflict: "workspace_id" })
      .select(CONNECTION_COLUMNS)
      .single();
    if (error || !saved) {
      console.error("[reviews:callback] save", error?.code);
      await revokeToken(refreshToken);
      return finish("error=save");
    }

    if (single) await syncConnection(admin, saved as ConnectionRow).catch(() => undefined);
    return finish(single ? "connected=1" : "pick=1");
  } catch (error) {
    console.error("[reviews:callback]", error instanceof Error ? error.message : error);
    // 403 = Business Profile API not enabled, 429 = project not yet approved (quota 0).
    const noApiAccess = error instanceof GoogleApiError && (error.status === 403 || error.status === 429);
    return finish(noApiAccess ? "error=api_access" : "error=google");
  }
}

export const GET = withApiErrors(handleGET);
