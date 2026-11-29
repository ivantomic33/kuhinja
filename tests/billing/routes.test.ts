import { beforeEach, expect, it, vi } from "vitest";
import { PLANS } from "@/lib/billing/plans";
import { POST as cancellation } from "@/app/api/billing/cancellation/route";
import { POST as changePlan } from "@/app/api/billing/change-plan/route";
import { POST as portal } from "@/app/api/billing/portal/route";
import { POST as transaction } from "@/app/api/billing/transaction/route";
import { createPriceHistoryAction } from "@/lib/plan/actions";

const { rpc, getUser } = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, rpc }),
}));

const csrfRoutes = [
  {
    name: "transaction",
    POST: transaction,
    url: "https://treuplate.example/api/billing/transaction",
    error: { error: "FORBIDDEN" },
  },
  {
    name: "portal",
    POST: portal,
    url: "https://treuplate.example/api/billing/portal",
    error: { error: "FORBIDDEN" },
  },
  {
    name: "cancellation",
    POST: cancellation,
    url: "https://treuplate.example/api/billing/cancellation",
    error: { error: { code: "FORBIDDEN" } },
  },
  {
    name: "change-plan",
    POST: changePlan,
    url: "https://treuplate.example/api/billing/change-plan",
    error: { error: { code: "FORBIDDEN" } },
  },
] as const;

function csrfPost(url: string, origin?: string, body: object = {}) {
  const headers = new Headers({ "content-type": "application/json" });
  if (origin) headers.set("Origin", origin);
  return new Request(url, { method: "POST", body: JSON.stringify(body), headers });
}

const request = (body: object) => new Request("http://localhost/api/billing/change-plan", {
  method: "POST",
  body: JSON.stringify(body),
  headers: { Origin: "http://localhost" },
});

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "verified" } } });
  rpc.mockResolvedValue({ data: { plan: "free", status: null, features: PLANS.free.features, limits: PLANS.free.limits, grace: false, trial_ends_at: null } });
});

for (const route of csrfRoutes) {
  it(`${route.name} rejects a missing Origin`, async () => {
    const response = await route.POST(csrfPost(route.url));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual(route.error);
  });

  it(`${route.name} rejects Origin: https://evil.example`, async () => {
    const response = await route.POST(csrfPost(route.url, "https://evil.example"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual(route.error);
  });

  it(`${route.name} same-origin request proceeds past CSRF`, async () => {
    const response = await route.POST(csrfPost(route.url, new URL(route.url).origin));
    expect(response.status).not.toBe(403);
  });
}

it("denies a direct request from an authenticated user without a subscription", async () => {
  const response = await changePlan(request({ planKey: "pro", interval: "monthly" }));
  expect(response.status).toBe(402);
  expect(await response.json()).toMatchObject({ error: { code: "UPGRADE_REQUIRED" } });
  expect(rpc).toHaveBeenCalledWith("get_entitlements", { p_user_id: "verified" });
});

it("denies direct access to the price-history action", async () => {
  const result = await createPriceHistoryAction({
    ingredient_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    price: 10,
  });
  expect(result).toMatchObject({ error: { code: "UPGRADE_REQUIRED", status: 402 } });
});

it("rejects client-supplied Paddle price IDs", async () => {
  const response = await changePlan(request({ planKey: "pro", interval: "monthly", priceId: "pri_other" }));
  expect(response.status).toBe(400);
});
