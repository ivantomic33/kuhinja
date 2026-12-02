import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sr } from "@/lib/i18n/sr";

const {
  signUp, signInWithPassword, signOut, getUser, resetPasswordForEmail, serverRpc, from,
  adminRpc, createUser, headers, settings, requireAdminAction,
} = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  serverRpc: vi.fn(),
  from: vi.fn(),
  adminRpc: vi.fn(),
  createUser: vi.fn(),
  headers: vi.fn(),
  settings: vi.fn(),
  requireAdminAction: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { signUp, signInWithPassword, signOut, getUser, resetPasswordForEmail },
    rpc: serverRpc,
    from,
  }),
  createAnonClient: () => ({ rpc: serverRpc }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: adminRpc, auth: { admin: { createUser } }, from: () => ({ upsert: vi.fn() }) }),
}));
vi.mock("@/lib/admin/settings", () => ({ getPublicSettings: settings }));
vi.mock("@/lib/admin/guard", () => ({
  requireAdminAction,
  requestMeta: async () => ({ ip: null, userAgent: null }),
}));

import { forgotPasswordAction, loginAction, registerAction } from "@/lib/auth/actions";
import { setAccessAction } from "@/lib/admin/actions";
import { rateLimitKey } from "@/lib/security/rate-limit";

const open = {
  loginEnabled: true,
  signupEnabled: true,
  emailConfirmationRequired: true,
  emailConfirmationResumeAt: null,
  maintenance: { enabled: false, title: null, message: null, eta: null },
  available: true,
};
const user = { id: "u1", user_metadata: {} };
const login = { email: "Cook@Example.test", password: "test-password" };
const register = {
  email: "cook@example.test",
  password: "test-password",
  fullName: "Petar",
  venueName: "Kuhinja",
  acceptTerms: true as const,
  marketingOptIn: false,
};

const fetchMock = vi.fn();

function siteverify(body: Record<string, unknown>) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
}

function enableCaptcha() {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  headers.mockResolvedValue(new Headers({ "x-real-ip": "203.0.113.7" }));
  settings.mockResolvedValue(open);
  adminRpc.mockResolvedValue({ data: true, error: null });
  serverRpc.mockResolvedValue({ data: { is_admin: false, suspended: false, maintenance: false, banners: [] }, error: null });
  signInWithPassword.mockResolvedValue({ data: { user, session: {} }, error: null });
  signUp.mockResolvedValue({ data: { user: { ...user, identities: [{}] }, session: null }, error: null });
  signOut.mockResolvedValue({ error: null });
  resetPasswordForEmail.mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert: async () => ({ error: null }) });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("CAPTCHA (Cloudflare Turnstile)", () => {
  it("is skipped when not configured", async () => {
    expect(await loginAction(login)).toMatchObject({ success: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a missing token without calling Supabase or Cloudflare", async () => {
    enableCaptcha();
    expect(await loginAction(login)).toMatchObject({ success: false, message: sr.auth.errors.captchaFailed });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects a token Cloudflare refuses", async () => {
    enableCaptcha();
    siteverify({ success: false, "error-codes": ["invalid-input-response"] });
    expect(await loginAction(login, "bad-token")).toMatchObject({ success: false, message: sr.auth.errors.captchaFailed });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects a token solved for a different form", async () => {
    enableCaptcha();
    siteverify({ success: true, action: "register" });
    expect(await loginAction(login, "token")).toMatchObject({ success: false });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("fails closed when Cloudflare is unreachable", async () => {
    enableCaptcha();
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await forgotPasswordAction({ email: login.email }, "token")).toMatchObject({ success: false });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("accepts a valid token and forwards the client IP", async () => {
    enableCaptcha();
    siteverify({ success: true, action: "login" });
    expect(await loginAction(login, "good-token")).toMatchObject({ success: true });
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("response")).toBe("good-token");
    expect(body.get("remoteip")).toBe("203.0.113.7");
  });
});

describe("rate limits", () => {
  it("blocks login once the per-email window is used up", async () => {
    adminRpc.mockImplementation(async (_fn: string, args: { p_bucket: string }) => ({
      data: args.p_bucket !== "login:email",
      error: null,
    }));
    expect(await loginAction(login)).toMatchObject({
      success: false,
      message: sr.auth.errors.rateLimited,
      error: { code: "RATE_LIMITED" },
    });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("counts the client IP and the normalised email, never the raw values", async () => {
    await loginAction(login);
    const calls = adminRpc.mock.calls.map(([fn, args]) => ({ fn, ...args }));
    expect(calls).toEqual(expect.arrayContaining([
      expect.objectContaining({ fn: "auth_rate_limit_hit", p_bucket: "login:ip", p_key_hash: rateLimitKey("login:ip", "203.0.113.7") }),
      expect.objectContaining({ p_bucket: "login:email", p_key_hash: rateLimitKey("login:email", "cook@example.test") }),
    ]));
    expect(JSON.stringify(calls)).not.toContain("example.test");
    expect(JSON.stringify(calls)).not.toContain("203.0.113.7");
  });

  it("fails open when the limiter itself errors", async () => {
    adminRpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
    expect(await loginAction(login)).toMatchObject({ success: true });
  });

  it("answers forgot-password like a sent email when one inbox is being flooded", async () => {
    adminRpc.mockImplementation(async (_fn: string, args: { p_bucket: string }) => ({
      data: args.p_bucket !== "forgot:email",
      error: null,
    }));
    expect(await forgotPasswordAction({ email: login.email })).toEqual({ success: true, message: sr.auth.resetEmailSent });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("blocks registration from an IP that is over its limit", async () => {
    adminRpc.mockImplementation(async (_fn: string, args: { p_bucket: string }) => ({
      data: args.p_bucket !== "register:ip",
      error: null,
    }));
    expect(await registerAction(register)).toMatchObject({ success: false, error: { code: "RATE_LIMITED" } });
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe("registration does not reveal which emails have accounts", () => {
  it("answers an already-registered email exactly like a new sign-up", async () => {
    const fresh = await registerAction(register);
    signUp.mockResolvedValueOnce({ data: { user: { ...user, identities: [] }, session: null }, error: null });
    const taken = await registerAction(register);
    expect(taken).toEqual(fresh);
    expect(taken).toEqual({ success: true, needsEmailConfirmation: true, message: sr.auth.registerSuccess });
  });

  it("also hides Supabase's explicit 'already registered' error", async () => {
    signUp.mockResolvedValueOnce({ data: { user: null, session: null }, error: { message: "User already registered", status: 422 } });
    expect(await registerAction(register)).toEqual({ success: true, needsEmailConfirmation: true, message: sr.auth.registerSuccess });
    expect(JSON.stringify(await registerAction(register))).not.toContain(sr.auth.errors.emailTaken);
  });
});

describe("email confirmation can no longer be bypassed", () => {
  it("uses the confirming signUp even when an old switch row says confirmation is off", async () => {
    settings.mockResolvedValue({ ...open, emailConfirmationRequired: false, emailConfirmationResumeAt: "2999-01-01T00:00:00Z" });
    expect(await registerAction(register)).toMatchObject({ success: true, needsEmailConfirmation: true });
    expect(signUp).toHaveBeenCalledOnce();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("refuses to switch confirmation off in the admin panel", async () => {
    const result = await setAccessAction({ key: "confirmation", enabled: false, reason: "SMTP pao", hours: 1, confirmWord: "x" });
    expect(result).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(requireAdminAction).not.toHaveBeenCalled();
  });
});
