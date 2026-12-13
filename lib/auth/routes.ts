/**
 * Explicit allow-list for middleware (default-deny).
 * Anything not matched here requires a session.
 *
 * Canonical module for public routing. Prefer importing from here.
 *
 * Access classes:
 * - public — anyone (signed in or out)
 * - guest  — signed-out only (signed-in users go to /dashboard)
 * - auth   — signed-in only
 */

export type RouteAccess = "public" | "guest" | "auth";

const EXACT_ROUTES: Record<string, RouteAccess> = {
  "/": "guest",
  "/login": "guest",
  "/login/2fa": "auth", // Middleware lets an aal1 session with a verified factor reach only this page.
  "/register": "guest",
  "/forgot-password": "guest",
  "/reset-password": "public",
  "/checkout": "public",
  "/premium": "public",
  "/kako-poceti": "public",
  "/rezervacije": "public",
  "/rezervacije/potvrda": "public", // Guest email link; the action checks the hashed token.
  "/blog/kuhinja-trebovanje-namernice-recenzije": "public",
  "/welcome": "public",
  "/faq": "public",
  "/pravila-koriscenja": "public",
  "/privatnost": "public",
  "/privacy": "public",
  "/terms": "public",
  "/povracaj-novca": "public",
  "/auth/callback": "public",
  "/api/webhooks/paddle": "public",
  "/api/google-reviews/connect": "public", // The route checks the session + manager role itself.
  "/api/google-reviews/callback": "public", // OAuth return; verifies state cookie + session itself.
  "/api/account/delete": "public", // The route verifies the fresh bearer token.
  "/api/billing/transaction": "public",
  "/api/billing/portal": "public",
  "/api/billing/entitlements": "public",
  "/api/csp-report": "public", // Browsers send violation reports without cookies.
  "/api/email/unsubscribe": "public", // Email link without login; the route verifies the signed token.
  "/auth/legal-consent": "auth",
  "/robots.txt": "public",
  "/sitemap.xml": "public",
  "/~offline": "public",
  "/dashboard": "auth",
  "/ingredients": "auth",
  "/haccp": "auth",
  "/otpad": "auth",
  "/premium/ponuda": "auth",
  "/premium/success": "auth",
  "/premium/upravljanje": "auth",
  "/purchase-orders": "auth",
  "/raspored": "auth",
  "/recenzije": "auth",
  "/stolovi": "auth",
  "/recipes": "auth",
  "/scaler": "auth",
  "/settings": "auth",
  "/settings/billing": "auth",
  "/settings/nalog": "auth",
  "/settings/opasna-zona": "auth",
  "/settings/paket": "auth",
  "/settings/restoran": "auth",
  "/settings/tim": "auth",
  "/shift": "auth",
  "/podrska": "auth",
  "/tutorijal": "auth",
  "/skladiste": "auth",
  "/popis": "auth",
  "/trebovanje": "auth",
  "/uvoz": "auth",
  "/normativi": "auth",
  "/allergens": "auth",
  "/notifications": "auth",
  // Middleware verifies admin membership. Pages and actions also enforce role and aal2.
  "/admin": "auth",
  // Also serves signed-out visitors during maintenance.
  "/odrzavanje": "public",
  // Design preview without a session; the page itself 404s outside `next dev`.
  ...(process.env.NODE_ENV === "development" ? { "/dev-preview": "public" as const } : {}),
};

/**
 * Signed-in page sections, without the leading slash, for the noindex and
 * no-store headers in next.config.ts. Derived from EXACT_ROUTES so a new
 * private section cannot be missed. Never yields "premium" itself: only its
 * children are auth, and /premium/:path* would also match the pricing page.
 */
export const PRIVATE_PAGE_PREFIXES: readonly string[] = Object.entries(EXACT_ROUTES)
  .filter(([, access]) => access === "auth")
  .map(([path]) => path.slice(1))
  .filter((path, _, all) => !all.some((other) => path.startsWith(`${other}/`)));

const PREFIX_ROUTES: Array<{ prefix: string; access: RouteAccess }> = [
  { prefix: "/r/", access: "public" },
  { prefix: "/invite/", access: "public" },
  { prefix: "/purchase-orders/", access: "auth" },
  { prefix: "/recipes/", access: "auth" },
  { prefix: "/scaler/", access: "auth" },
  { prefix: "/shift/", access: "auth" },
  { prefix: "/settings/", access: "auth" },
  { prefix: "/premium/", access: "auth" },
  { prefix: "/admin/", access: "auth" },
  { prefix: "/api/", access: "auth" },
];

function normalizePath(pathname: string): string {
  const noQuery = pathname.split("?")[0] ?? pathname;
  if (noQuery.length > 1 && noQuery.endsWith("/")) return noQuery.slice(0, -1);
  return noQuery || "/";
}

export function isAdminPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return path === "/admin" || path.startsWith("/admin/");
}

/** Classify a URL pathname or an App Router page path such as `/recipes/[id]`. */
export function classifyRoute(pathname: string): RouteAccess | null {
  const path = normalizePath(pathname);
  if (EXACT_ROUTES[path]) return EXACT_ROUTES[path];
  for (const { prefix, access } of PREFIX_ROUTES) {
    if (path.startsWith(prefix) || `${path}/` === prefix) return access;
  }
  return null;
}

/** Logged-in users are sent to /dashboard from these entry points. */
export const AUTH_ENTRY_ROUTES = new Set(
  Object.entries(EXACT_ROUTES)
    .filter(([, access]) => access === "guest")
    .map(([path]) => path),
);

export function isPublicPath(pathname: string): boolean {
  const access = classifyRoute(pathname);
  return access === "public" || access === "guest";
}

export function isAuthEntryPath(pathname: string): boolean {
  return AUTH_ENTRY_ROUTES.has(normalizePath(pathname));
}

export function isGuestPath(pathname: string): boolean {
  return classifyRoute(pathname) === "guest";
}

/**
 * Document navigations (HTML) should refresh/verify the session in middleware.
 * Server actions and non-document fetches authorize themselves per request.
 */
export function isHtmlNavigation(request: {
  method: string;
  headers: { get(name: string): string | null };
}): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const accept = request.headers.get("accept") ?? "";
  if (request.headers.get("rsc") === "1" || accept.includes("text/x-component")) return false;
  const destination = request.headers.get("sec-fetch-dest");
  return destination === "document" || destination === "iframe" ||
    accept.split(",").some((type) => type.split(";")[0].trim() === "text/html");
}

/**
 * Pages that belong in sitemap.xml.
 * Guest home, public pricing, the getting-started guide, FAQ, and legal drafts.
 * Auth screens, checkout, welcome, and token routes stay out.
 */
export const SITEMAP_PATHS = [
  "/",
  "/premium",
  "/kako-poceti",
  "/faq",
  "/blog/kuhinja-trebovanje-namernice-recenzije",
  "/pravila-koriscenja",
  "/privatnost",
  "/povracaj-novca",
] as const;

/**
 * robots.txt Disallow rules.
 * `/premium` itself stays crawlable (public pricing). A trailing slash blocks
 * only signed-in children such as `/premium/ponuda`.
 */
export const ROBOTS_DISALLOW = [
  "/dashboard",
  "/settings",
  "/podrska",
  "/tutorijal",
  "/ingredients",
  "/recipes",
  "/scaler",
  "/shift",
  "/trebovanje",
  "/skladiste",
  "/popis",
  "/raspored",
  "/otpad",
  "/haccp",
  "/recenzije",
  "/stolovi",
  "/purchase-orders",
  "/uvoz",
  "/normativi",
  "/odrzavanje",
  "/premium/",
  "/api/",
  "/auth/",
] as const;

export function isRobotsDisallowed(pathname: string): boolean {
  const path = normalizePath(pathname);
  return ROBOTS_DISALLOW.some((rule) => {
    if (rule.endsWith("/")) return path.startsWith(rule);
    return path === rule || path.startsWith(`${rule}/`);
  });
}

/** Auth routes that lack a crawler exclusion. Admin routes send a noindex header. */
export function authRoutesMissingRobotsRule(): string[] {
  const missing: string[] = [];
  for (const [path, access] of Object.entries(EXACT_ROUTES)) {
    if (access === "auth" && !isAdminPath(path) && !isRobotsDisallowed(path)) missing.push(path);
  }
  for (const { prefix, access } of PREFIX_ROUTES) {
    if (access !== "auth") continue;
    const sample = prefix.endsWith("/") ? `${prefix}x` : prefix;
    if (!isAdminPath(sample) && !isRobotsDisallowed(sample)) missing.push(prefix);
  }
  return missing;
}
