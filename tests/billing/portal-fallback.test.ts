import { beforeEach, expect, it, vi } from "vitest";

const { getUser, rpc, from, create } = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, rpc, from }),
}));
vi.mock("@/lib/paddle/sdk", () => ({
  paddleSdk: () => ({ customerPortalSessions: { create } }),
}));
vi.mock("@/lib/paddle/config", () => ({
  getPaddleConfig: () => ({ PADDLE_API_KEY: "test", NEXT_PUBLIC_PADDLE_ENVIRONMENT: "sandbox" }),
}));

import { POST } from "@/app/api/billing/portal/route";
import { PLANS } from "@/lib/billing/plans";

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "verified" } } });
  create.mockResolvedValue({ urls: { general: { overview: "https://paddle.example/portal" } } });
});

it("falls back to profiles.paddle_customer_id when entitlements have no subscription row", async () => {
  rpc.mockResolvedValue({
    data: {
      plan: "free",
      status: null,
      features: PLANS.free.features,
      limits: PLANS.free.limits,
      grace: false,
      trial_ends_at: null,
      paddle_customer_id: null,
    },
    error: null,
  });
  from.mockReturnValue({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { paddle_customer_id: "ctm_" + "c".repeat(26) },
          error: null,
        }),
      }),
    }),
  });

  const response = await POST(new Request("https://treuplate.example/api/billing/portal", {
    method: "POST",
    headers: { Origin: "https://treuplate.example" },
  }));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ url: "https://paddle.example/portal" });
  expect(create).toHaveBeenCalledWith("ctm_" + "c".repeat(26));
});
