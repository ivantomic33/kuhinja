import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import PaymentSuccessPage from "./page";

const { getEntitlement, sync } = vi.hoisted(() => ({
  getEntitlement: vi.fn(), sync: vi.fn(async () => false),
}));
vi.mock("@/lib/billing/entitlements", () => ({ getEntitlement }));
vi.mock("@/lib/billing/sync-subscription", () => ({ syncPaddleSubscriptionForUser: sync }));
vi.mock("@/lib/supabase/server", () => ({
  getServerUser: async () => ({ id: "signed-in-user" }),
  createClient: async () => ({}),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

beforeEach(() => vi.clearAllMocks());

it("shows the active plan and a link to the dashboard after server confirmation", async () => {
  getEntitlement.mockResolvedValue({ plan: "pro", status: "active", isPremium: true });
  const html = renderToStaticMarkup(await PaymentSuccessPage());
  expect(html).toContain("Pretplata je aktivna");
  expect(html).toContain("Pro");
  expect(html).toContain('href="/dashboard"');
  expect(sync).not.toHaveBeenCalled();
});

it("distinguishes a confirmed trial from an active paid subscription", async () => {
  getEntitlement.mockResolvedValue({ plan: "starter", status: "trialing", isPremium: true });
  const html = renderToStaticMarkup(await PaymentSuccessPage());
  expect(html).toContain("Probni period je aktivan");
  expect(html).toContain("Starter");
  expect(html).not.toContain("Pretplata je aktivna");
});

it("shows confirmation when a pending subscription activates during reconciliation", async () => {
  getEntitlement.mockResolvedValueOnce({ plan: "free", status: null });
  getEntitlement.mockResolvedValueOnce({ plan: "business", status: "active" });
  const html = renderToStaticMarkup(await PaymentSuccessPage());
  expect(sync).toHaveBeenCalledOnce();
  expect(html).toContain("Pretplata je aktivna");
  expect(html).toContain("Business");
});

it.each([
  { plan: "pro", status: "past_due", isPremium: true },
  { plan: "free", status: "active", isPremium: true },
])("waits while Paddle has not confirmed an active paid plan: %o", async (entitlement) => {
  getEntitlement.mockResolvedValue(entitlement);
  const html = renderToStaticMarkup(await PaymentSuccessPage());
  expect(html).toContain("Proveravamo status pretplate");
  expect(html).not.toContain('href="/dashboard"');
  expect(sync).toHaveBeenCalledWith("signed-in-user");
});
