import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/auth/callback/route";

const { exchangeCodeForSession, updateUser, signOut, from, upsert, getUser, adminUpsert } = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), from: vi.fn(), upsert: vi.fn(),
  getUser: vi.fn(), adminUpsert: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession, updateUser, signOut, getUser }, from }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ upsert: adminUpsert }) }),
}));

const acceptedAt = "2026-11-24T10:00:00.000Z";
const request = new NextRequest("https://treuplate.test/auth/callback?code=valid-code&next=/login");

beforeEach(() => {
  vi.resetAllMocks();
  const data = { user: {
    id: "verified-user", app_metadata: { provider: "email" },
    user_metadata: { legal_consent: { terms: "terms-at-signup", privacy: "privacy-at-signup", acceptedAt } },
  } };
  exchangeCodeForSession.mockResolvedValue({ data, error: null });
  getUser.mockResolvedValue({ data, error: null });
  adminUpsert.mockResolvedValue({ error: { code: "42501" } });
  const select = { eq: () => ({ limit: () => ({ maybeSingle: async () => ({ data: { id: "venue" } }) }) }) };
  from.mockImplementation((table) => table === "legal_consents" ? { upsert } : { select: () => select });
  upsert.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

it("records the versions and time from signup under the verified callback user", async () => {
  const response = await GET(request);
  expect(response.headers.get("location")).toBe("https://treuplate.test/dashboard");
  expect(upsert.mock.calls[0]?.[0]).toEqual([
    { user_id: "verified-user", document: "terms", version: "terms-at-signup", accepted_at: acceptedAt },
    { user_id: "verified-user", document: "privacy", version: "privacy-at-signup", accepted_at: acceptedAt },
  ]);
});

it("returns the verified user to the public tunnel rather than the internal Next host", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://kitchen-tunnel.example");
  const throughTunnel = new NextRequest("https://localhost:3000/auth/callback?code=valid-code&next=/login", {
    headers: { host: "localhost:3000", "x-forwarded-host": "kitchen-tunnel.example" },
  });
  expect((await GET(throughTunnel)).headers.get("location")).toBe("https://kitchen-tunnel.example/dashboard");
});

it("returns to login for retry if the authenticated insert fails", async () => {
  upsert.mockResolvedValue({ error: { code: "42501" } });
  expect((await GET(request)).headers.get("location")).toBe("https://treuplate.test/login?consent=retry");
  expect(signOut).toHaveBeenCalledOnce();
  expect(updateUser).not.toHaveBeenCalled();
});

it("keeps the checkout selection if the email link opens without the original browser session", async () => {
  exchangeCodeForSession.mockResolvedValue({ data: { user: null }, error: { code: "flow_state_not_found" } });
  const checkout = "/checkout?plan_key=pro&interval=monthly";
  const callback = new NextRequest(`https://treuplate.test/auth/callback?code=confirmed-email&next=${encodeURIComponent(checkout)}`);
  const location = new URL((await GET(callback)).headers.get("location")!);
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("next")).toBe(checkout);
  expect(location.searchParams.get("callback")).toBe("retry");
  expect(upsert).not.toHaveBeenCalled();
});

it("does not keep an external destination after a provider error", async () => {
  const callback = new NextRequest("https://treuplate.test/auth/callback?error_code=access_denied&next=https://other.example");
  const location = new URL((await GET(callback)).headers.get("location")!);
  expect(location.origin).toBe("https://treuplate.test");
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("next")).toBeNull();
  expect(location.searchParams.get("callback")).toBe("retry");
});

it("keeps the password recovery session available when the consent store is unavailable", async () => {
  upsert.mockResolvedValue({ error: { code: "42501" } });
  const recovery = new NextRequest("https://treuplate.test/auth/callback?code=valid-code&next=/reset-password");
  expect((await GET(recovery)).headers.get("location")).toBe("https://treuplate.test/reset-password");
  expect(signOut).not.toHaveBeenCalled();
});
