import { beforeEach, expect, it, vi } from "vitest";

const { redirect, requireActionUser, signOut } = vi.hoisted(() => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
  requireActionUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/admin/gate", () => ({ getRequestGate: vi.fn() }));
vi.mock("@/lib/admin/settings", () => ({ getPublicSettings: vi.fn() }));
vi.mock("@/lib/server/action", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/action")>()),
  requireActionUser,
}));

import { signOutEverywhereAction } from "./actions";

beforeEach(() => vi.clearAllMocks());

it("revokes every session with scope global, then redirects to /login", async () => {
  signOut.mockResolvedValue({ error: null });
  requireActionUser.mockResolvedValue({ user: { id: "u" }, supabase: { auth: { signOut } } });
  await expect(signOutEverywhereAction()).rejects.toThrow("NEXT_REDIRECT");
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "global" });
  expect(redirect).toHaveBeenCalledWith("/login");
});

it("does not redirect when Supabase refuses the sign-out", async () => {
  signOut.mockResolvedValue({ error: { message: "Request rate limit reached", status: 429 } });
  requireActionUser.mockResolvedValue({ user: { id: "u" }, supabase: { auth: { signOut } } });
  const result = await signOutEverywhereAction();
  expect(result.success).toBe(false);
  expect(redirect).not.toHaveBeenCalled();
});

it("requires a signed-in user", async () => {
  requireActionUser.mockResolvedValue({ error: { code: "UNAUTHORIZED", message: "x" } });
  const result = await signOutEverywhereAction();
  expect(result).toMatchObject({ success: false, error: { code: "UNAUTHORIZED" } });
  expect(signOut).not.toHaveBeenCalled();
});
