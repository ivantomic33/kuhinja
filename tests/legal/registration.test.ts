import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginAction, registerAction } from "@/lib/auth/actions";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { sr } from "@/lib/i18n/sr";

const { signUp, signInWithPassword, signOut, from, upsert, updateUser, getUser, adminUpsert, headers } = vi.hoisted(() => ({
  signUp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn(),
  from: vi.fn(), upsert: vi.fn(), updateUser: vi.fn(), getUser: vi.fn(), adminUpsert: vi.fn(), headers: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp, signInWithPassword, signOut, updateUser, getUser }, from }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ upsert: adminUpsert }), rpc: async () => ({ data: true, error: null }) }),
}));

const input = {
  email: "cook@example.test", password: "test-password", fullName: "Petar", venueName: "Kuhinja",
  acceptTerms: true as const, marketingOptIn: false,
};
const acceptedAt = "2026-11-24T11:03:00.000Z";
const pending = { terms: "previous-terms", privacy: "previous-privacy", acceptedAt };
const user = { id: "user-1", user_metadata: { legal_consent: pending } };

beforeEach(() => {
  vi.resetAllMocks();
  headers.mockResolvedValue(new Headers());
  signUp.mockResolvedValue({ data: { user, session: null }, error: null });
  signInWithPassword.mockResolvedValue({ data: { user, session: {} }, error: null });
  from.mockReturnValue({ upsert });
  upsert.mockResolvedValue({ error: null });
  updateUser.mockResolvedValue({ error: null });
  getUser.mockResolvedValue({ data: { user }, error: null });
  adminUpsert.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("email registration consent", () => {
  it("rejects missing or unchecked consent before calling Auth", async () => {
    for (const acceptTerms of [undefined, false]) {
      const result = await registerAction({ ...input, acceptTerms } as typeof input);
      expect(result).toMatchObject({ success: false, fieldErrors: { acceptTerms: expect.any(String) } });
    }
    expect(signUp).not.toHaveBeenCalled();
  });

  it("sends server versions to signup metadata and waits when there is no session", async () => {
    expect(await registerAction(input)).toMatchObject({ success: true });
    expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ data: expect.objectContaining({
        legal_consent: {
          terms: LEGAL_VERSIONS.terms.version,
          privacy: LEGAL_VERSIONS.privacy.version,
          acceptedAt: expect.any(String),
        },
      }) }),
    }));
    expect(from).not.toHaveBeenCalled();
  });

  it("sends a public confirmation URL to users registering through the HTTPS tunnel", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://kitchen-tunnel.example/");
    headers.mockResolvedValue(new Headers({
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-forwarded-host": "kitchen-tunnel.example",
      "x-forwarded-proto": "https",
    }));
    expect(await registerAction(input)).toMatchObject({ success: true });
    expect(signUp.mock.calls[0]?.[0].options.emailRedirectTo)
      .toBe("https://kitchen-tunnel.example/auth/callback?next=/login");
  });

  it("stores both mandatory rows and opted-in marketing before signing out an immediate session", async () => {
    signUp.mockResolvedValueOnce({ data: {
      user: { ...user, user_metadata: { legal_consent: { ...pending, marketing: "marketing-version" } } },
      session: {},
    }, error: null });
    expect(await registerAction({ ...input, marketingOptIn: true })).toMatchObject({ success: true });
    expect(from).toHaveBeenCalledWith("legal_consents");
    expect(upsert).toHaveBeenCalledWith([
      { user_id: user.id, document: "terms", version: pending.terms, accepted_at: acceptedAt },
      { user_id: user.id, document: "privacy", version: pending.privacy, accepted_at: acceptedAt },
      { user_id: user.id, document: "marketing", version: "marketing-version", accepted_at: acceptedAt },
    ], { onConflict: "user_id,document,version", ignoreDuplicates: true });
    expect(upsert.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  });

  it("points to login when signup created an account but saving consent has to be retried", async () => {
    signUp.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    upsert.mockResolvedValueOnce({ error: { code: "test-error" } });
    expect(await registerAction(input)).toMatchObject({
      success: true, needsEmailConfirmation: false, message: sr.auth.errors.legalConsentRetryLogin,
    });
    expect(signOut).toHaveBeenCalledOnce();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("does not report login success without an authenticated session", async () => {
    signInWithPassword.mockResolvedValueOnce({ data: { user, session: null }, error: null });
    expect(await loginAction(inputForLogin())).toMatchObject({ success: false });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("retries with the accepted versions on password login and preserves pending metadata when storage fails", async () => {
    upsert.mockResolvedValueOnce({ error: { code: "test-error" } });
    expect(await loginAction(inputForLogin())).toMatchObject({ success: false });
    expect(updateUser).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledOnce();
    expect(await loginAction(inputForLogin())).toMatchObject({ success: true });
    expect(upsert.mock.calls[1]).toEqual(upsert.mock.calls[0]);
    expect(updateUser).toHaveBeenCalledWith({ data: { legal_consent: null } });
  });

  it("completes login for a recreated account when the authenticated consent write is denied", async () => {
    upsert.mockResolvedValueOnce({ error: { code: "42501" } });
    expect(await loginAction(inputForLogin())).toMatchObject({ success: true });
    expect(getUser).toHaveBeenCalledOnce();
    expect(adminUpsert.mock.calls[0]).toEqual(upsert.mock.calls[0]);
    expect(updateUser).toHaveBeenCalledWith({ data: { legal_consent: null } });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("does not retry with server privileges when the current session belongs to another account", async () => {
    upsert.mockResolvedValueOnce({ error: { code: "42501" } });
    getUser.mockResolvedValueOnce({ data: { user: { ...user, id: "different-user" } }, error: null });
    expect(await loginAction(inputForLogin())).toMatchObject({ success: false });
    expect(adminUpsert).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });
});

function inputForLogin() {
  return { email: input.email, password: input.password };
}
