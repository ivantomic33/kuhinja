import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const { authenticate, transact } = vi.hoisted(() => ({ authenticate: vi.fn(), transact: vi.fn() }));
vi.mock("@/lib/server/action", () => ({ requireActionUser: authenticate }));
vi.mock("@/lib/paddle/checkout", () => ({ createCheckoutTransaction: transact }));

const auth = { user: { id: "verified-user" }, supabase: {} };

function request(body: object, origin: string | null = "https://treuplate.example") {
  const headers = new Headers({ "content-type": "application/json" });
  if (origin) headers.set("Origin", origin);
  return new Request("https://treuplate.example/api/billing/transaction", {
    method: "POST", body: JSON.stringify(body), headers,
  });
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllEnvs());

it("rejects a missing Origin before auth", async () => {
  const response = await POST(request({ priceTier: "monthly" }, null));
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "FORBIDDEN" });
  expect(authenticate).not.toHaveBeenCalled();
  expect(transact).not.toHaveBeenCalled();
});

it("rejects a mismatched Origin before auth", async () => {
  const response = await POST(request({ priceTier: "monthly" }, "https://evil.example"));
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "FORBIDDEN" });
  expect(authenticate).not.toHaveBeenCalled();
  expect(transact).not.toHaveBeenCalled();
});

it("responds with 401 without a verified session", async () => {
  authenticate.mockResolvedValue({ error: { code: "UNAUTHORIZED" } });
  expect((await POST(request({ priceTier: "monthly" }))).status).toBe(401);
  expect(transact).not.toHaveBeenCalled();
});

it("allows only the configured HTTPS tunnel to rewrite the checkout origin", async () => {
  const host = "checkout-tunnel.example";
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", `https://${host}`);
  authenticate.mockResolvedValue(auth);
  transact.mockResolvedValue({ transactionId: "txn_example" });
  const tunneled = (forwardedHost: string) => new Request("https://localhost:3000/api/billing/transaction", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "x-forwarded-host": forwardedHost,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ plan_key: "starter", interval: "monthly" }),
  });

  expect((await POST(tunneled("other-tunnel.example"))).status).toBe(403);
  expect((await POST(tunneled(host))).status).toBe(200);
  expect(transact).toHaveBeenCalledExactlyOnceWith(auth, { plan_key: "starter", interval: "monthly" });
});

it("rejects a client-provided user ID and forwards only the verified identity", async () => {
  authenticate.mockResolvedValue(auth);
  expect((await POST(request({ priceTier: "monthly", user_id: "another-user" }))).status).toBe(400);
  expect(transact).not.toHaveBeenCalled();

  transact.mockResolvedValue({ transactionId: "txn_example" });
  expect(await (await POST(request({ priceTier: "monthly" }))).json()).toEqual({ transactionId: "txn_example" });
  expect(transact).toHaveBeenCalledExactlyOnceWith(auth, { interval: "monthly", plan_key: "pro" });
});

it("passes through a subscription conflict", async () => {
  authenticate.mockResolvedValue(auth);
  transact.mockResolvedValue({ status: 409, error: "EXISTING_SUBSCRIPTION" });
  expect((await POST(request({ priceTier: "yearly" }))).status).toBe(409);
});
