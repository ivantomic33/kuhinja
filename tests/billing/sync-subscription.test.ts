import { beforeEach, expect, it, vi } from "vitest";

const { rpc, from, list } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc, from }),
}));

vi.mock("@/lib/billing/paddle-server", () => ({
  paddleClient: () => ({ list }),
}));

vi.mock("@/lib/billing/plans", () => ({
  planFromPriceId: (id: string) => (id.startsWith("pri_pro") ? "pro" : null),
}));

import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";

const userId = "11111111-1111-4111-8111-111111111111";
const customerId = "ctm_" + "c".repeat(26);
const subscriptionId = "sub_" + "s".repeat(26);
const priceId = "pri_pro" + "p".repeat(20);

function chain(result: unknown) {
  const api = {
    select: vi.fn(() => api),
    eq: vi.fn(() => api),
    in: vi.fn(() => api),
    limit: vi.fn(() => api),
    maybeSingle: vi.fn(async () => result),
  };
  return api;
}

beforeEach(() => {
  vi.resetAllMocks();
  list.mockImplementation(async function* () {
    yield {
      id: subscriptionId,
      customer_id: customerId,
      status: "trialing",
      current_billing_period: null,
      next_billed_at: null,
      scheduled_change: null,
      items: [{ price: { id: priceId, billing_cycle: null }, quantity: 1, trial_dates: { ends_at: "2030-01-15T00:00:00Z" } }],
      custom_data: null,
    };
  });
});

it("upserts an entitled Paddle subscription when the local row is missing", async () => {
  const profile = chain({ data: { paddle_customer_id: customerId }, error: null });
  const local = chain({ data: null, error: null });
  from.mockImplementation((table: string) => (table === "profiles" ? profile : local));
  rpc.mockResolvedValue({ data: "processed", error: null });

  await expect(syncPaddleSubscriptionForUser(userId)).resolves.toBe(true);
  expect(rpc).toHaveBeenCalledWith("apply_paddle_subscription", expect.objectContaining({
    p_transaction_id: null,
    p_subscription: expect.objectContaining({
      paddle_customer_id: customerId,
      paddle_subscription_id: subscriptionId,
      status: "trialing",
      plan_key: "pro",
      user_id: userId,
    }),
  }));
});

it("skips Paddle when an active local subscription already exists", async () => {
  const profile = chain({ data: { paddle_customer_id: customerId }, error: null });
  const local = chain({ data: { id: "local" }, error: null });
  from.mockImplementation((table: string) => (table === "profiles" ? profile : local));

  await expect(syncPaddleSubscriptionForUser(userId)).resolves.toBe(true);
  expect(list).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});
