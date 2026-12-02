import { NextRequest, NextResponse } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isPublicPath } from "@/lib/auth/routes";
import { config, middleware } from "@/middleware";

const { updateSession, getPublicSettings, getRequestGate } = vi.hoisted(() => ({
  updateSession: vi.fn(),
  getPublicSettings: vi.fn(),
  getRequestGate: vi.fn(),
}));
vi.mock("@/lib/supabase/middleware", () => ({ updateSession }));
vi.mock("@/lib/admin/settings", () => ({ getPublicSettings }));
vi.mock("@/lib/admin/gate", () => ({ getRequestGate }));
vi.mock("@/lib/security/csp", () => ({
  buildCsp: () => "csp-test",
  buildCspReportOnly: () => "csp-test",
  createCspNonce: () => "test-nonce",
  CSP_HEADER: "Content-Security-Policy",
  CSP_REPORT_ONLY_HEADER: "Content-Security-Policy-Report-Only",
  NONCE_HEADER: "x-nonce",
}));

const publicPaths = [
  "/", "/login", "/register", "/forgot-password", "/reset-password", "/auth/callback",
  "/r/", "/r/token", "/premium", "/faq", "/pravila-koriscenja", "/privatnost",
  "/povracaj-novca", "/robots.txt", "/sitemap.xml", "/odrzavanje",
];

const protectedPaths = [
  "/dashboard", "/ingredients", "/recipes", "/recipes/1", "/raspored", "/trebovanje",
  "/shift", "/shift/1", "/scaler", "/scaler/1", "/settings", "/settings/billing",
  "/api/versioned-update", "/dummy-new-page", "/private.png", "/premium/upravljanje", "/faq/new",
  "/privatnost/draft", "/pravila-koriscenja/draft", "/povracaj-novca/draft",
  "/auth/callback-extra", "/auth/callback/extra", "/recipe-token", "/r-extra/one",
];

function request(path: string, init: ConstructorParameters<typeof NextRequest>[1] = {}) {
  return new NextRequest(new URL(path, "https://treuplate.test"), init);
}

const cookie = "sb-localhost-auth-token.0=session-value";
const adminInvite = `/admin/pozivnica?t=${"a".repeat(43)}`;

beforeEach(() => {
  updateSession.mockReset();
  getPublicSettings.mockReset().mockResolvedValue({ maintenance: { enabled: false } });
  getRequestGate.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it.each(["/admin", "/admin/2fa", "/admin/dnevnik/csv", "/admin/pozivnica", "/admin/pozivnica?t=invalid"])(
  "returns a private 404 for anonymous requests to %s",
  async (path) => {
    const response = await middleware(request(path, { headers: { accept: "text/html" } }));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
    expect(updateSession).not.toHaveBeenCalled();
  },
);

it("preserves sign-in for a well-formed invite and suppresses the referrer", async () => {
  const response = await middleware(request(adminInvite));
  const location = new URL(response.headers.get("location")!);
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("next")).toBe(adminInvite);
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
});

it.each([["GET", "text/html"], ["GET", "text/x-component"], ["POST", "text/html"]])(
  "hides admin routes from signed-in non-admins on %s %s requests",
  async (method, accept) => {
    const rpc = vi.fn().mockResolvedValue({ data: { role: null }, error: null });
    const session = NextResponse.next();
    session.cookies.set("sb-localhost-auth-token.0", "refreshed");
    updateSession.mockResolvedValue({ supabase: { rpc }, supabaseResponse: session, user: { id: "user-1" } });
    const response = await middleware(request("/admin/korisnici", { method, headers: { cookie, accept } }));
    expect(response.status).toBe(404);
    expect(response.cookies.get("sb-localhost-auth-token.0")?.value).toBe("refreshed");
    expect(rpc).toHaveBeenCalledWith("admin_me");
  },
);

it("lets a recognized admin reach the server-side 2FA gate", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: { role: "reader", aal2: false }, error: null });
  updateSession.mockResolvedValue({ supabase: { rpc }, supabaseResponse: NextResponse.next(), user: { id: "admin-1" } });
  const response = await middleware(request("/admin", { headers: { cookie, accept: "text/html" } }));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("fails closed when the admin role lookup fails", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202" } });
  updateSession.mockResolvedValue({ supabase: { rpc }, supabaseResponse: NextResponse.next(), user: { id: "user-1" } });
  expect((await middleware(request("/admin", { headers: { cookie } }))).status).toBe(404);
});

it("lets signed-in invitees reach the acceptance flow without an admin role", async () => {
  const rpc = vi.fn();
  updateSession.mockResolvedValue({ supabase: { rpc }, supabaseResponse: NextResponse.next(), user: { id: "user-1" } });
  const response = await middleware(request(adminInvite, { headers: { cookie, accept: "text/html" } }));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(rpc).not.toHaveBeenCalled();
});

it.each(["/", "/faq", "/dashboard"])("sends anonymous visitors from %s to maintenance", async (path) => {
  getPublicSettings.mockResolvedValue({ maintenance: { enabled: true } });
  const response = await middleware(request(path, { headers: { accept: "text/html" } }));
  expect(response.headers.get("location")).toBe("https://treuplate.test/odrzavanje");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(updateSession).not.toHaveBeenCalled();
});

it.each([false, true])("checks the administrator exception (%s) for client navigation", async (isAdmin) => {
  getPublicSettings.mockResolvedValue({ maintenance: { enabled: true } });
  const session = NextResponse.next();
  session.cookies.set("sb-localhost-auth-token.0", "refreshed");
  const supabase = {};
  updateSession.mockResolvedValue({ supabase, supabaseResponse: session, user: { id: "user-1" } });
  getRequestGate.mockResolvedValue({ isAdmin });

  const response = await middleware(request("/recipes", { headers: { cookie, rsc: "1" } }));
  expect(getRequestGate).toHaveBeenCalledWith(supabase);
  expect(response.headers.get("location")).toBe(isAdmin ? null : "https://treuplate.test/odrzavanje");
  expect(response.cookies.get("sb-localhost-auth-token.0")?.value).toBe("refreshed");
});

it.each(["/login", "/auth/callback", "/odrzavanje", "/api/webhooks/paddle"])(
  "keeps %s reachable during maintenance",
  async (path) => {
    getPublicSettings.mockResolvedValue({ maintenance: { enabled: true } });
    const response = await middleware(request(path, { headers: { accept: "text/html" } }));
    expect(response.headers.get("location")).toBeNull();
    expect(getPublicSettings).not.toHaveBeenCalled();
  },
);

it.each(publicPaths)("allows %s anonymously without requesting Auth", async (path) => {
  expect(isPublicPath(path)).toBe(true);
  expect((await middleware(request(path))).headers.get("location")).toBeNull();
  expect(updateSession).not.toHaveBeenCalled();
});

it.each(protectedPaths)("requires a session for %s by default", async (path) => {
  expect(isPublicPath(path)).toBe(false);
  expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: path })).toBe(true);
  const response = await middleware(request(path));
  const location = new URL(response.headers.get("location")!);
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("next")).toBe(path);
  expect(updateSession).not.toHaveBeenCalled();
});

it.each(["/~offline", "/sw.js", "/swe-worker-abc.js", "/manifest.json", "/icons/icon-v3.svg", "/opengraph-image", "/twitter-image", "/_next/static/a.js", "/_next/image"])(
  "excludes the infrastructure resource %s from session middleware",
  (path) => expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: path })).toBe(false)
);

it("verifies HTML and preserves refreshed cookie attributes on redirects", async () => {
  const response = NextResponse.next();
  response.cookies.set("sb-localhost-auth-token.0", "refreshed", {
    path: "/", secure: true, httpOnly: true, sameSite: "lax",
  });
  updateSession.mockResolvedValue({ supabaseResponse: response, user: { id: "user-1" } });
  const redirect = await middleware(request("/login", { headers: { cookie, accept: "text/html" } }));
  expect(new URL(redirect.headers.get("location")!).pathname).toBe("/dashboard");
  expect(redirect.cookies.get("sb-localhost-auth-token.0")).toMatchObject({
    value: "refreshed", secure: true, httpOnly: true, sameSite: "lax",
  });
  expect(updateSession).toHaveBeenCalledOnce();
});

it("keeps direct loopback redirects on the host that owns the session cookie", async () => {
  const response = await middleware(new NextRequest("http://localhost:3000/settings/billing", {
    headers: { host: "127.0.0.1:3000", "x-forwarded-host": "127.0.0.1:3000", accept: "text/html" },
  }));
  expect(response.headers.get("location")).toBe("http://127.0.0.1:3000/login?next=%2Fsettings%2Fbilling");
});

it("keeps a verified session and its dashboard redirect on the configured public tunnel", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://kitchen-tunnel.example");
  updateSession.mockResolvedValue({ supabaseResponse: NextResponse.next(), user: { id: "user-1" } });
  const response = await middleware(new NextRequest("https://localhost:3000/login", {
    headers: { host: "localhost:3000", "x-forwarded-host": "kitchen-tunnel.example", cookie, accept: "text/html" },
  }));
  expect(response.headers.get("location")).toBe("https://kitchen-tunnel.example/dashboard");
});

it("redirects a protected document when its session cookie fails verification", async () => {
  updateSession.mockResolvedValue({ supabaseResponse: NextResponse.next(), user: null });
  const response = await middleware(request("/dashboard", { headers: { cookie, "sec-fetch-dest": "document" } }));
  expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
  expect(updateSession).toHaveBeenCalledOnce();
});

it.each([
  ["accept", "text/html"],
  ["rsc", "1"],
])("routes verified premium requests with %s to the protected shell", async (header, value) => {
  const session = NextResponse.next();
  session.cookies.set("sb-localhost-auth-token.0", "refreshed");
  updateSession.mockResolvedValue({ supabaseResponse: session, user: { id: "user-1" } });

  const response = await middleware(request("/premium?campaign=trial", { headers: { [header]: value, cookie } }));

  expect(response.headers.get("x-middleware-rewrite")).toBe("https://treuplate.test/premium/ponuda?campaign=trial");
  expect(response.cookies.get("sb-localhost-auth-token.0")?.value).toBe("refreshed");
  expect(updateSession).toHaveBeenCalledWith(expect.anything(), expect.any(Headers), header === "rsc" ? "claims" : "user");
});

it("keeps stale premium sessions on guest pricing and returns the refreshed cookies", async () => {
  const session = NextResponse.next();
  session.cookies.set("sb-localhost-auth-token.0", "", { maxAge: 0 });
  updateSession.mockResolvedValue({ supabaseResponse: session, user: null });

  const response = await middleware(request("/premium", { headers: { cookie, rsc: "1" } }));

  expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  expect(response.cookies.get("sb-localhost-auth-token.0")?.maxAge).toBe(0);
});

it.each([
  ["/dashboard", "POST", "text/html"],
  ["/dashboard", "GET", "text/x-component"],
  ["/dashboard", "GET", "application/json"],
  ["/api/versioned-update", "GET", "text/html"],
  ["/auth/callback", "GET", "text/html"],
  ["/robots.txt", "GET", "text/html"],
  ["/sitemap.xml", "GET", "text/html"],
])("delegates %s %s %s to the app without requesting Auth in middleware", async (path, method, accept) => {
  expect((await middleware(request(path, { method, headers: { cookie, accept } }))).headers.get("location")).toBeNull();
  expect(updateSession).not.toHaveBeenCalled();
});

it("does not advertise the environment or Supabase project on /login", async () => {
  const project = "abcdefghijklmnopqrst";
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `https://${project}.supabase.co`);
  vi.stubEnv("TREUPLATE_DEPLOYMENT", "staging");
  const headers = (await middleware(request("/login"))).headers;
  expect(headers.has("x-treuplate-environment")).toBe(false);
  expect(headers.has("x-treuplate-supabase-project")).toBe(false);
});
