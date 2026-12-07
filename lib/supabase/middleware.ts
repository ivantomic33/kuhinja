import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decodeJwtPayload, mfaPending, REMEMBER_COOKIE, sessionExpired } from "@/lib/auth/session-policy";
import { getSupabaseCookieOptions, mergeSupabaseCookieOptions } from "@/lib/supabase/cookie-options";

/**
 * @param requestHeaders - Optional mutated request headers (e.g. x-nonce for CSP).
 *   When set, forwarded on every NextResponse.next so Server Components see them.
 * @param authCheck - Use verified JWT claims when routing only needs a session identity.
 * Sessions older than SESSION_MAX_AGE_S are signed out here (cookies cleared,
 * user null). `mfaPending` is only known in "user" mode (needs the factor list).
 */
export async function updateSession(
  request: NextRequest,
  requestHeaders?: Headers,
  authCheck: "user" | "claims" = "user",
) {
  const nextWithHeaders = () =>
    NextResponse.next(
      requestHeaders
        ? {
            request: {
              headers: requestHeaders,
            },
          }
        : { request },
    );

  let supabaseResponse = nextWithHeaders();
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value === "1";

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseCookieOptions(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          requestHeaders?.set("cookie", request.cookies.toString());
          supabaseResponse = nextWithHeaders();
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, mergeSupabaseCookieOptions(options, remember));
          });
        },
      },
    }
  );

  const expire = async () => {
    await supabase.auth.signOut({ scope: "local" });
    return { supabase, supabaseResponse, user: null, mfaPending: false };
  };

  if (authCheck === "claims") {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    const user = !error && claims?.sub && claims.role === "authenticated"
      ? { id: claims.sub }
      : null;
    if (user && sessionExpired(claims)) return expire();
    return { supabase, supabaseResponse, user, mfaPending: false };
  }

  // Locally verified claims settle most HTML loads: aal2, or the signed `mfa_enrolled`
  // claim from auth_hook_custom_access_token says no factor exists. Auth is only asked
  // when MFA may be pending or the token predates that claim.
  // shortcut: no per-request session-revocation check here (≤ JWT exp), same as RLS/PostgREST;
  // server actions still call getUser().
  const { data: claimData, error: claimError } = await supabase.auth.getClaims();
  const verified = claimData?.claims;
  if (!claimError && verified?.sub && verified.role === "authenticated") {
    if (sessionExpired(verified)) return expire();
    if (verified.aal === "aal2" || verified.mfa_enrolled === false) {
      return { supabase, supabaseResponse, user: { id: verified.sub }, mfaPending: false };
    }
  }

  // Refresh session — important for Server Components
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, supabaseResponse, user, mfaPending: false };

  // getUser() just had Auth verify this access token, so reading its claims is safe.
  const { data: { session } } = await supabase.auth.getSession();
  const claims = decodeJwtPayload(session?.access_token);
  if (sessionExpired(claims)) return expire();

  return { supabase, supabaseResponse, user, mfaPending: mfaPending(claims?.aal, user.factors) };
}
