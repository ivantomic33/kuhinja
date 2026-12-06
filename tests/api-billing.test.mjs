import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

test("billing mutations fail closed when the database lock is unavailable", async () => {
  for (const code of ["PGRST202", "PGRST203", "42883", "42501"]) {
    let mutated = false;
    const { withPlanMutation } = loadTs("lib/billing/paddle-server.ts", {
      "@/lib/supabase/admin": { createAdminClient: () => ({ rpc: async () => ({ data: null, error: { code } }) }) },
    });
    await assert.rejects(withPlanMutation("user", async () => { mutated = true; }), /lock/i);
    assert.equal(mutated, false);
  }
});

test("billing locks release after both success and a failed mutation", async () => {
  const calls = [];
  const { withPlanMutation } = loadTs("lib/billing/paddle-server.ts", {
    "@/lib/supabase/admin": { createAdminClient: () => ({ rpc: async (name) => { calls.push(name); return { data: true, error: null }; } }) },
  });
  assert.equal(await withPlanMutation("user", async () => 7), 7);
  await assert.rejects(withPlanMutation("user", async () => { throw new Error("mutation failed"); }), /mutation failed/);
  assert.deepEqual(calls, ["claim_billing_lock", "release_billing_lock", "claim_billing_lock", "release_billing_lock"]);
});

test("reconcile ids distinguish cancellation and paid access while staying idempotent", () => {
  const { reconcileEventId } = loadTs("lib/billing/apply-paddle-snapshot.ts", {
    "@/lib/supabase/admin": { createAdminClient: () => ({}) },
  });
  const subscription = { id: "sub_example" };
  const payload = { paddle_subscription_id: subscription.id, status: "active", current_period_end: "2027-01-01", price_id: "pri_example", cancel_at_period_end: false, paid_access_plan: null, paid_access_until: null };
  const key = reconcileEventId(subscription, payload);
  assert.equal(reconcileEventId(subscription, { ...payload }), key);
  assert.notEqual(reconcileEventId(subscription, { ...payload, cancel_at_period_end: true }), key);
  assert.notEqual(reconcileEventId(subscription, { ...payload, paid_access_plan: "business", paid_access_until: "2027-01-01" }), key);
  assert.equal(reconcileEventId(subscription, { ...payload, canceled_at: "2027-01-01" }), reconcileEventId(subscription, { ...payload, canceled_at: "2027-01-02" }));
});

test("public billing catalog deduplicates concurrent loads and expires its cache", async () => {
  const saved = { api: process.env.PADDLE_API_KEY, environment: process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT, now: Date.now };
  process.env.PADDLE_API_KEY = "fake";
  process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT = "sandbox";
  let now = 1_000;
  let requests = 0;
  Date.now = () => now;
  try {
    const { getBillingCatalog } = loadTs("lib/billing/catalog.ts", {
      react: { cache: (fn) => fn },
      "./plans": { priceIdFor: (plan, interval) => `${plan}_${interval}`, trialPriceIdFor: () => null },
      "./paddle-server": { paddleClient: () => ({ get: async (id) => {
        requests++;
        await Promise.resolve();
        return { status: "active", billing_cycle: { frequency: 1, interval: id.endsWith("yearly") ? "year" : "month" }, trial_period: null, unit_price: { amount: "1000", currency_code: "RSD" } };
      } }) },
    });
    const [first, concurrent] = await Promise.all([getBillingCatalog(), getBillingCatalog()]);
    assert.deepEqual(first, concurrent);
    assert.equal(requests, 4);
    assert.deepEqual(await getBillingCatalog(), first);
    assert.equal(requests, 4);
    now += 300_001;
    await getBillingCatalog();
    assert.equal(requests, 8);
    process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT = "production";
    await getBillingCatalog();
    assert.equal(requests, 12);
  } finally {
    Date.now = saved.now;
    if (saved.api === undefined) delete process.env.PADDLE_API_KEY; else process.env.PADDLE_API_KEY = saved.api;
    if (saved.environment === undefined) delete process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT; else process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT = saved.environment;
  }
});

test("banner dismissal reports a database failure", async () => {
  const { dismissBannerAction } = loadTs("lib/admin/banner-actions.ts", {
    "@/lib/server/action": {
      actionData: (data) => ({ data }), actionError: (code, message) => ({ error: { code, message } }),
      internalError: () => ({ error: { code: "INTERNAL_ERROR", message: "Unavailable" } }),
      isActionError: (value) => "error" in value,
      parseActionInput: (schema, input) => ({ data: schema.parse(input) }),
      requireActionUser: async () => ({ supabase: { rpc: async () => ({ error: { code: "XX000" } }) } }),
    },
  });
  const result = await dismissBannerAction({ id: "00000000-0000-4000-8000-000000000001" });
  assert.equal(result.error?.code, "INTERNAL_ERROR");
});

test("lifting a suspension reports Auth failures instead of success", async () => {
  const session = { supabase: { rpc: async () => ({ data: ["user"], error: null }) } };
  const { liftSuspensionAction } = loadTs("lib/admin/actions.ts", {
    "next/cache": { revalidatePath: () => {} },
    "@/lib/admin/guard": { requireAdminAction: async () => session, requestMeta: async () => ({ ip: null, userAgent: null }) },
    "@/lib/supabase/admin": { createAdminClient: () => ({ auth: { admin: { updateUserById: async () => ({ error: { status: 503, message: "unavailable" } }) } } }) },
  });
  const result = await liftSuspensionAction({ userId: "00000000-0000-4000-8000-000000000001", reason: "User request" });
  assert.equal(result.error?.code, "INTERNAL_ERROR");
});
