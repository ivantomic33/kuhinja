import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { POST } from "@/app/api/stripe/webhook/route";

const secret = "whsec_unit_test_only";
const timestamp = 1_790_000_000;
const body = JSON.stringify({
  id: "evt_Test",
  type: "customer.subscription.updated",
  created: timestamp,
  data: {
    object: {
      id: "sub_Test",
      object: "subscription",
      customer: "cus_Test",
      status: "active",
      items: { data: [{ price: { id: "price_Test" }, current_period_end: timestamp + 3600 }] },
    },
    previous_attributes: { status: "trialing" },
  },
});

function signed(payload: string, stamped: number, raw = payload) {
  const digest = createHmac("sha256", secret).update(`${stamped}.${payload}`).digest("hex");
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST", body: raw, headers: { "stripe-signature": `t=${stamped},v1=${digest}` },
  });
}

beforeEach(() => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  vi.spyOn(Date, "now").mockReturnValue(timestamp * 1000);
  rpc.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("does not persist tampered or stale requests", async () => {
  expect((await POST(signed(body, timestamp, body + " "))).status).toBe(400);
  expect((await POST(signed(body, timestamp - 301))).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});

it("validates the signed event and acknowledges a database replay", async () => {
  rpc.mockResolvedValue({ data: "duplicate", error: null });
  const response = await POST(signed(body, timestamp));
  expect(await response.json()).toEqual({ received: true, outcome: "duplicate" });
  expect(rpc).toHaveBeenCalledWith("apply_stripe_subscription_event", expect.objectContaining({
    p_event_id: "evt_Test",
    p_customer_id: "cus_Test",
    p_previous_status: "trialing",
    p_subscription: expect.objectContaining({ stripe_subscription_id: "sub_Test", status: "active" }),
  }));
});

it("responds with a retryable error when persisting a verified event fails", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
  expect((await POST(signed(body, timestamp))).status).toBe(500);
});
