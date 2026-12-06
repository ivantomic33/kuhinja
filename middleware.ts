import { NextResponse, type NextRequest } from "next/server";
import { getRequestGate } from "@/lib/admin/gate";
import { ADMIN_INVITE_PATH, isAdminInviteToken } from "@/lib/admin/invite";
import { isAdminRole } from "@/lib/admin/roles";
import { isMaintenanceEnabledCached } from "@/lib/admin/settings";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { authOrigin } from "@/lib/auth/origin";
import { MFA_PATH } from "@/lib/auth/session-policy";
import { classifyRoute, isAdminPath, isHtmlNavigation } from "@/lib/auth/routes";
import {
  buildCsp,
  createCspNonce,
  CSP_HEADER,
  NONCE_HEADER,
} from "@/lib/security/csp";
import { applySecurityHeaders } from "@/lib/security/headers";
import { updateSession } from "@/lib/supabase/middleware";

/** Supabase session cookies, including chunked `auth-token.0` names. */
function hasSupabaseAuthCookie(request: NextRequest) {
  return request.cookies.getAll().some(
    (cookie) =>
      /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name),
  );
}

/**
 * Copy every refreshed session cookie onto the outgoing response.
 * Passing the cookie object keeps path, httpOnly, sameSite, secure, maxAge, and expires.
 */
function copySessionCookies(
  response: NextResponse,
  session: NextResponse,
) {
  session.cookies.getAll().forEach((cookie) => {
    response.cookies.set(cookie);
  });
  return response;
}

function loginRedirectUrl(request: NextRequest) {
  const url = new URL("/login", authOrigin(request.headers, request.nextUrl.origin));
  const next = safeRedirectPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  url.searchParams.set("next", next);
  return url;
}

function routeAccess(pathname: string) {
  const access = classifyRoute(pathname);
  if (access) return access;
  if (process.env.NODE_ENV === "development") {
    console.warn(`[middleware] Unclassified route "${pathname}"; treating as auth`);
  }
  return "auth" as const;
}

const MAINTENANCE_EXEMPT_PATHS = new Set([
  "/odrzavanje", "/login", "/auth/callback", "/robots.txt", "/sitemap.xml",
]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const access = routeAccess(pathname);
  const adminPath = isAdminPath(pathname);

  // Per-request nonce for Next.js inline scripts (see lib/security/csp.ts).
  const nonce = createCspNonce();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  const cspValue = buildCsp(nonce);
  requestHeaders.set(CSP_HEADER, cspValue);

  const finish = (response: NextResponse) => {
    applySecurityHeaders(response.headers, cspValue);
    if (adminPath || pathname.startsWith("/api/")) {
      response.headers.set("Cache-Control", "private, no-store");
    }
    if (adminPath) {
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  };

  const next = () =>
    finish(
      NextResponse.next({
        request: { headers: requestHeaders },
      }),
    );

  const hasSessionCookie = hasSupabaseAuthCookie(request);
  const htmlNavigation = isHtmlNavigation(request);
  const authCheck = htmlNavigation ? "user" : "claims";
  let session: Awaited<ReturnType<typeof updateSession>> | undefined;

  if (adminPath) {
    const notFound = () => new NextResponse("Not found", { status: 404 });
    const invite = pathname === ADMIN_INVITE_PATH || pathname === `${ADMIN_INVITE_PATH}/`;
    if (invite) {
      const tokens = request.nextUrl.searchParams.getAll("t");
      if (tokens.length !== 1 || !isAdminInviteToken(tokens[0])) return finish(notFound());
    } else {
      if (!hasSessionCookie) return finish(notFound());
      const { supabase, supabaseResponse, user } = await updateSession(request, requestHeaders, authCheck);
      if (user) {
        const { data, error } = await supabase.rpc("admin_me");
        if (!error && isAdminRole((data as { role?: unknown } | null)?.role)) {
          return finish(supabaseResponse);
        }
      }
      return finish(copySessionCookies(notFound(), supabaseResponse));
    }
  }

  if (
    (request.method === "GET" || request.method === "HEAD") &&
    !pathname.startsWith("/api/") &&
    !MAINTENANCE_EXEMPT_PATHS.has(pathname) &&
    (await isMaintenanceEnabledCached())
  ) {
    if (hasSessionCookie) {
      session = await updateSession(request, requestHeaders, authCheck);
    }
    const gate = session?.user ? await getRequestGate(session.supabase) : null;
    if (!gate?.isAdmin || gate.suspended) {
      const url = new URL("/odrzavanje", authOrigin(request.headers, request.nextUrl.origin));
      const response = NextResponse.redirect(url);
      response.headers.set("Cache-Control", "private, no-store");
      return finish(session ? copySessionCookies(response, session.supabaseResponse) : response);
    }
  }

  // Each API handler verifies its own cookie or bearer-token identity.
  // Forward expired sessions too so JSON consumers receive an HTTP auth error.
  if (pathname.startsWith("/api/")) return next();

  if (!hasSessionCookie) {
    if (access === "public" || access === "guest") return next();
    return finish(NextResponse.redirect(loginRedirectUrl(request)));
  }

  // Premium has separate guest and account trees for both HTML and Flight.
  const premiumOffer = pathname === "/premium";
  // Public HTML, APIs, and Flight requests authorize themselves per request.
  if (
    pathname.startsWith("/api/") ||
    (access === "public" && !premiumOffer) ||
    (!premiumOffer && !htmlNavigation)
  ) {
    return session ? finish(session.supabaseResponse) : next();
  }

  const { supabaseResponse, user, mfaPending } = session ?? await updateSession(request, requestHeaders, authCheck);

  // Password done, second factor not yet: only the 2FA page is reachable.
  if (user && mfaPending && pathname !== MFA_PATH) {
    const url = new URL(MFA_PATH, authOrigin(request.headers, request.nextUrl.origin));
    if (access === "auth") url.searchParams.set("next", safeRedirectPath(`${pathname}${request.nextUrl.search}`));
    return finish(copySessionCookies(NextResponse.redirect(url), supabaseResponse));
  }
  if (user && !mfaPending && pathname === MFA_PATH) {
    const url = new URL("/dashboard", authOrigin(request.headers, request.nextUrl.origin));
    return finish(copySessionCookies(NextResponse.redirect(url), supabaseResponse));
  }

  // Default-deny: unclassified and auth HTML routes need a verified session.
  if (!user && access === "auth") {
    return finish(copySessionCookies(NextResponse.redirect(loginRedirectUrl(request)), supabaseResponse));
  }

  if (user && access === "guest") {
    const url = new URL("/dashboard", authOrigin(request.headers, request.nextUrl.origin));
    return finish(copySessionCookies(NextResponse.redirect(url), supabaseResponse));
  }

  if (user && premiumOffer) {
    const url = request.nextUrl.clone();
    url.pathname = "/premium/ponuda";
    const rewrite = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    return finish(copySessionCookies(rewrite, supabaseResponse));
  }

  return finish(supabaseResponse);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets, images, and PWA files.
     * @serwist/next writes the service worker to public/sw.js (swDest in
     * next.config.ts). That file is already excluded as sw.js.
     * swe-worker.js and swe-worker-*.js are not a Serwist output name here:
     * package.json scripts and public/ only ship sw.js. The pattern is not a
     * typo for sw.js. It stays so a worker published under that name is not
     * session-gated. manifest.json and icons stay excluded too.
     */
    "/((?!_next/(?:static|image)(?:/|$)|(?:favicon\\.ico|sw\\.js|swe-worker(?:-[^/]+)?\\.js|manifest\\.json|~offline|opengraph-image|twitter-image)$|icons/|landing/).*)",
  ],
};
