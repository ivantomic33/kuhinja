import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { POST } from "./route";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/paddle/config", () => ({
  getPaddleConfig: () => ({
    PADDLE_WEBHOOK_SECRET: "verification-test-fixture",
    PADDLE_API_KEY: "unit_test",
    NEXT_PUBLIC_PADDLE_ENVIRONMENT: process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT ?? "sandbox",
  }),
  paddleId: (prefix: string) => z.string().startsWith(prefix + "_"),
}));

const secret = "verification-test-fixture";
const data = {
  id: "sub_" + "s".repeat(26),
  customer_id: "ctm_" + "c".repeat(26),
  transaction_id: "txn_" + "t".repeat(26),
  status: "active",
  items: [{ price: { id: "pri_" + "p".repeat(26) } }],
  custom_data: { user_id: "11111111-1111-4111-8111-111111111111" },
  billing_cycle: { interval: "month", frequency: 1 },
  current_billing_period: null,
  scheduled_change: null,
};
function request({
  tampered = false, age = 0, fakeSignature = false,
  eventType = "subscription.created", status = data.status, snapshot = {}, eventId = "evt_" + "e".repeat(26),
}: { tampered?: boolean; age?: number; fakeSignature?: boolean; eventType?: string; status?: string; snapshot?: Record<string, unknown>; eventId?: string } = {}) {
  const body = JSON.stringify({
    event_id: eventId,
    event_type: eventType,
    occurred_at: "2026-11-27T12:00:00Z",
    data: { ...data, status, ...snapshot },
  });
  const timestamp = Math.floor(Date.now() / 1000) - age;
  const digest = fakeSignature
    ? "0".repeat(64)
    : createHmac("sha256", secret).update(`${timestamp}:${body}`).digest("hex");
  return new Request("http://localhost/api/webhooks/paddle", {
    method: "POST", headers: { "paddle-signature": `ts=${timestamp};h1=${digest}` },
    body: tampered ? body + " " : body,
  });
}

beforeEach(() => rpc.mockReset());
afterEach(() => vi.unstubAllEnvs());

it("rejects altered or expired signatures before calling the database", async () => {
  expect((await POST(request({ fakeSignature: true }))).status).toBe(400);
  expect((await POST(request({ tampered: true }))).status).toBe(400);
  expect((await POST(request({ age: 30 }))).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});

it("acknowledges signed Paddle simulator traffic only in sandbox, without changing entitlements", async () => {
  const eventId = "ntfsimevt_" + "e".repeat(26);
  vi.stubEnv("NEXT_PUBLIC_PADDLE_ENVIRONMENT", "sandbox");
  expect((await POST(request({ eventId }))).status).toBe(200);
  expect((await POST(request({ eventId, fakeSignature: true }))).status).toBe(400);
  vi.stubEnv("NEXT_PUBLIC_PADDLE_ENVIRONMENT", "production");
  expect((await POST(request({ eventId }))).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});

it.each([
  ["subscription.updated", "active"],
  ["subscription.canceled", "canceled"],
  ["subscription.past_due", "past_due"],
])("synchronizes %s with status %s", async (eventType, status) => {
  rpc.mockResolvedValue({ data: "applied", error: null });
  expect((await POST(request({ eventType, status }))).status).toBe(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("apply_paddle_subscription", expect.objectContaining({
    p_event_type: eventType, p_transaction_id: null,
    p_subscription: expect.objectContaining({ status }),
  }));
});

it.each(["transaction.completed", "transaction.payment_failed"])(
  "acknowledges %s without overriding canonical subscription state", async (eventType) => {
    expect((await POST(request({ eventType }))).status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  },
);

it("acknowledges duplicate events through the atomic event RPC", async () => {
  rpc.mockResolvedValue({ data: "duplicate", error: null });
  expect((await POST(request())).status).toBe(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("apply_paddle_subscription", expect.objectContaining({
    p_event_type: "subscription.created", p_transaction_id: data.transaction_id,
    p_subscription: expect.objectContaining({ user_id: data.custom_data.user_id, paddle_customer_id: data.customer_id }),
  }));
});

it("returns a retryable error when the atomic event write fails", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
  expect((await POST(request())).status).toBe(500);
  expect(rpc).toHaveBeenCalledTimes(1);
});

it.each([
  ["TEAM", "team"], ["BUSINESS", "business"], ["ADVANCED", "business"],
])("writes a canonical plan for %s price IDs", async (alias, plan) => {
  const price = "pri_" + "l".repeat(26);
  vi.stubEnv(`PADDLE_PRICE_${alias}_MONTHLY_ID`, price);
  rpc.mockResolvedValue({ data: "processed", error: null });
  expect((await POST(request({ snapshot: { items: [{ price: { id: price } }] } }))).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("apply_paddle_subscription", expect.objectContaining({
    p_subscription: expect.objectContaining({ plan_key: plan }),
  }));
});

it("preserves verified legacy Business holdovers above Team and ignores tampering", async () => {
  const teamPrice = "pri_" + "t".repeat(26);
  const oldPrice = "pri_" + "a".repeat(26);
  const accessSecret = "access-secret";
  vi.stubEnv("PADDLE_PRICE_TEAM_MONTHLY_ID", teamPrice);
  vi.stubEnv("PADDLE_ACCESS_SECRET", accessSecret);
  const access = { plan: "advanced", interval: "year", priceId: oldPrice, until: "2030-01-01T00:00:00Z" };
  const signature = createHmac("sha256", accessSecret)
    .update(JSON.stringify([data.id, access.plan, access.interval, access.priceId, access.until])).digest("hex");
  rpc.mockResolvedValue({ data: "processed", error: null });
  for (const tampered of [false, true]) {
    rpc.mockClear();
    const snapshot = {
      items: [{ price: { id: teamPrice } }],
      custom_data: { ...data.custom_data, treuplate_paid_access: { ...access, signature, ...(tampered && { plan: "business" }) } },
    };
    expect((await POST(request({ snapshot }))).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("apply_paddle_subscription", expect.objectContaining({
      p_subscription: expect.objectContaining({
        plan_key: "team", paid_access_plan: tampered ? null : "business",
        paid_access_until: tampered ? null : access.until,
      }),
    }));
  }
});
