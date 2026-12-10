import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

const ME = "11111111-1111-4111-8111-111111111111";
const GONE = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const TXN = `txn_${"a".repeat(26)}`;

function setup({ profiles, customer }) {
  const patches = [];
  const rows = [{ id: ME, paddle_customer_id: null, full_name: "" }, ...profiles];
  const from = () => {
    const filters = [];
    let patch = null;
    const run = () => rows.filter((row) => filters.every(([key, value]) => row[key] === value));
    const chain = {
      select: () => chain,
      eq: (key, value) => (filters.push([key, value]), chain),
      update: (values) => ((patch = values), chain),
      limit: async () => ({ data: run(), error: null }),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => {
        const row = run()[0];
        if (row && patch) Object.assign(row, patch);
        return { data: row ?? null, error: row ? null : { code: "PGRST116" } };
      },
      upsert: async () => ({ error: null }),
    };
    return chain;
  };
  const api = {
    async *list() { yield customer; },
    patch: async (path, body) => (patches.push(body), { ...customer, ...body }),
    post: async (path) => (path === "/transactions" ? { id: TXN } : assert.fail("must not create a duplicate customer")),
    get: async () => ({}),
  };
  const { createCheckoutTransaction } = loadTs("lib/paddle/checkout.ts", {
    "@/lib/billing/entitlements-server": { hasPremium: async () => false },
    "@/lib/billing/paddle-server": { BillingConflict: class {}, paddleClient: () => api, withPlanMutation: (_id, fn) => fn() },
    "@/lib/billing/paddle-status": { isEntitledPaddleStatus: () => false },
    "@/lib/billing/plans": { priceIdFor: () => "pri_regular", trialPriceIdFor: () => null },
    "@/lib/billing/sync-subscription": { syncPaddleSubscriptionForUser: async () => true },
    "@/lib/legal/consent": { hasRequiredConsents: async () => true },
    "@/lib/supabase/admin": { createAdminClient: () => ({ from }) },
    "@/supabase/functions/_shared/paddle": { matchesPaddleInterval: () => true, matchingTrialPrice: () => true },
    "@/supabase/functions/_shared/paddle-checkout": {
      cancelPendingTransaction: async () => {},
      customerSubscriptions: async function* () {},
      pendingSignupTransactions: async function* () {},
    },
  });
  const checkout = () => createCheckoutTransaction(
    { user: { id: ME, email: "owner@example.com", email_confirmed_at: "2026-01-01" }, supabase: {} },
    { plan_key: "pro", interval: "month" },
  );
  return { checkout, patches, me: rows[0] };
}

test("checkout claims an orphaned Paddle customer whose account was deleted outside the app", async () => {
  const { checkout, patches, me } = setup({
    profiles: [],
    customer: { id: "ctm_old", status: "archived", custom_data: { supabase_user_id: GONE } },
  });
  assert.deepEqual(await checkout(), { transactionId: TXN });
  assert.equal(me.paddle_customer_id, "ctm_old");
  assert.deepEqual(patches, [{ custom_data: { supabase_user_id: ME } }, { status: "active" }]);
});

test("checkout claims a Paddle customer without an account link when no profile uses it", async () => {
  const { checkout, me } = setup({ profiles: [], customer: { id: "ctm_free", status: "active", custom_data: null } });
  assert.deepEqual(await checkout(), { transactionId: TXN });
  assert.equal(me.paddle_customer_id, "ctm_free");
});

test("checkout refuses a Paddle customer that still belongs to an existing account", async () => {
  const { checkout, patches } = setup({
    profiles: [{ id: OTHER, paddle_customer_id: null }],
    customer: { id: "ctm_taken", status: "active", custom_data: { supabase_user_id: OTHER } },
  });
  assert.deepEqual(await checkout(), { status: 409, error: "CUSTOMER_CONFLICT" });
  assert.deepEqual(patches, []);
});

test("checkout refuses a Paddle customer linked to another profile", async () => {
  const { checkout } = setup({
    profiles: [{ id: OTHER, paddle_customer_id: "ctm_linked" }],
    customer: { id: "ctm_linked", status: "active", custom_data: null },
  });
  assert.deepEqual(await checkout(), { status: 409, error: "CUSTOMER_CONFLICT" });
});
