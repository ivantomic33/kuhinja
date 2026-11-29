import { beforeEach, expect, it, vi } from "vitest";
import { requireManageableSubscription } from "@/lib/billing/guard";
import { PLANS } from "@/lib/billing/plans";

const { rpc, maybeSingle, eq } = vi.hoisted(() => ({ rpc: vi.fn(), maybeSingle: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const query = { select: () => query, eq, not: () => query, in: () => query,
      order: () => query, limit: () => query, maybeSingle };
    eq.mockReturnValue(query);
    return { auth: { getUser: async () => ({ data: { user: { id: "verified-owner" } } }) },
      rpc, from: () => query };
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: { plan: "business", status: "active", features: PLANS.business.features,
    limits: { members: 25, locations: null, recipes: null, ingredients: null, templates: null, timers: null, stockItems: null },
    grace: false, trial_ends_at: null } });
});

it.each([
  ["starter", "starter"], ["pro", "pro"], ["team", "team"], ["business", "business"], ["advanced", "business"],
])("allows management of %s rows with a canonical %s plan", async (input, expected) => {
  maybeSingle.mockResolvedValue({ data: {
    plan_key: input, paddle_customer_id: "ctm_owner", paddle_subscription_id: "sub_owner",
    status: "active", current_period_end: null, cancel_at_period_end: false,
  } });
  expect(await requireManageableSubscription()).toMatchObject({
    userId: "verified-owner", subscription: { plan_key: expected },
  });
  expect(eq).toHaveBeenCalledWith("user_id", "verified-owner");
});

it("rejects unknown stored plans rather than treating them as paid", async () => {
  maybeSingle.mockResolvedValue({ data: {
    plan_key: "invented", paddle_customer_id: "ctm_owner", paddle_subscription_id: "sub_owner",
  } });
  expect(await requireManageableSubscription()).toMatchObject({ error: { code: "UPGRADE_REQUIRED" } });
});
