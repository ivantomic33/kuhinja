import { beforeEach, describe, expect, it, vi } from "vitest";
import { sr } from "@/lib/i18n/sr";

const { signUp, signInWithPassword, signOut, getUser, rpc, headers, settings, createUser } = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  headers: vi.fn(),
  settings: vi.fn(),
  createUser: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp, signInWithPassword, signOut, getUser }, rpc, from: vi.fn() }),
  createAnonClient: () => ({ rpc }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { createUser } },
    from: () => ({ upsert: vi.fn() }),
    rpc: async () => ({ data: true, error: null }),
  }),
}));
vi.mock("@/lib/admin/settings", () => ({ getPublicSettings: settings }));

import { loginAction, registerAction } from "@/lib/auth/actions";

const open = {
  loginEnabled: true,
  signupEnabled: true,
  emailConfirmationRequired: true,
  emailConfirmationResumeAt: null,
  maintenance: { enabled: false, title: null, message: null, eta: null },
  available: true,
};
const input = {
  email: "cook@example.test",
  password: "test-password",
  fullName: "Petar",
  venueName: "Kuhinja",
  acceptTerms: true as const,
  marketingOptIn: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  headers.mockResolvedValue(new Headers());
  settings.mockResolvedValue(open);
  signInWithPassword.mockResolvedValue({ data: { user: { id: "u1", user_metadata: {} }, session: {} }, error: null });
  signOut.mockResolvedValue({ error: null });
});

describe("registration switch", () => {
  it("closed registration never calls signUp or the admin API", async () => {
    settings.mockResolvedValue({ ...open, signupEnabled: false });
    const r = await registerAction(input);
    expect(r).toMatchObject({ success: false, message: sr.auth.registerClosed });
    expect(signUp).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("login switch", () => {
  it("signs a non-admin out again when login is off", async () => {
    settings.mockResolvedValue({ ...open, loginEnabled: false });
    rpc.mockResolvedValue({ data: { is_admin: false, suspended: false, maintenance: false, banners: [] }, error: null });
    const r = await loginAction({ email: input.email, password: input.password });
    expect(r).toMatchObject({ success: false, message: sr.auth.errors.loginDisabled });
    expect(signOut).toHaveBeenCalled();
  });

  it("suspended accounts are always signed out", async () => {
    rpc.mockResolvedValue({ data: { is_admin: true, suspended: true, maintenance: false, banners: [] }, error: null });
    const r = await loginAction({ email: input.email, password: input.password });
    expect(r).toMatchObject({ success: false, message: sr.auth.errors.accountSuspended });
  });
});
