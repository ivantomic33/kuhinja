import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const { getUser, rpc, maybeSingle, list, patch, post, logError } = vi.hoisted(() => ({
  getUser: vi.fn(), rpc: vi.fn(), maybeSingle: vi.fn(),
  list: vi.fn(), patch: vi.fn(), post: vi.fn(), logError: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createAnonClient: () => ({ auth: { getUser } }) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) }),
}));
vi.mock("@/lib/billing/paddle-server", () => ({ paddleClient: () => ({ list, patch, post }) }));

const sessionId = "42cb8dae-94b5-4425-a0c0-f043df43bc2a";
const userId = "43f08dec-e20a-4573-b4ad-8dbd8bf4d510";
const accessToken = `head.${Buffer.from(JSON.stringify({ session_id: sessionId })).toString("base64url")}.signature`;
const tunnelHost = "kitchen-tunnel.example";
const tunnelOrigin = `https://${tunnelHost}`;

function request({ token = accessToken, origin = "https://treuplate.example", body = { confirmation: "OBRIŠI" } } = {}) {
  return new Request("https://treuplate.example/api/account/delete", {
    method: "POST",
    headers: { origin, authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(logError);
  getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  rpc.mockResolvedValue({ data: true, error: null });
  maybeSingle.mockResolvedValue({ data: { paddle_customer_id: null }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

it("removes the verified account through the Next.js endpoint, without an Edge Function", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ success: true });
  expect(getUser).toHaveBeenCalledWith(accessToken);
  const lock = rpc.mock.calls[0][1];
  const deletion = { p_user_id: userId, p_session_id: sessionId, p_token: lock.p_token };
  expect(rpc.mock.calls).toEqual([
    ["claim_billing_lock", { p_key: `customer:${userId}`, p_token: lock.p_token }],
    ["authorize_billing_account_deletion", deletion],
    ["delete_billing_account", deletion],
    ["release_billing_lock", lock],
  ]);
  expect(list).not.toHaveBeenCalled();
});

it("rejects cross-origin, unverified, and misconfirmed requests before using the service role", async () => {
  expect((await POST(request({ origin: "https://other.example" }))).status).toBe(403);
  expect((await POST(request({ body: { confirmation: " OBRIŠI" } }))).status).toBe(400);
  getUser.mockResolvedValue({ error: new Error("Invalid token"), data: { user: null } });
  expect((await POST(request())).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
});

it("checks the browser origin against the actual Host when Next uses localhost internally", async () => {
  const makeRequest = (origin: string) => new Request("http://localhost:3100/api/account/delete", {
    method: "POST",
    headers: { origin, host: "127.0.0.1:3100" },
  });
  expect((await POST(makeRequest("http://127.0.0.1:3100"))).status).toBe(401);
  expect((await POST(makeRequest("http://localhost:3100"))).status).toBe(403);
  expect((await POST(makeRequest("https://127.0.0.1:3100"))).status).toBe(403);
});

it("accepts the configured HTTPS tunnel while rejecting other forwarded origins", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", tunnelOrigin + "/");
  function throughTunnel(origin: string, site = "same-origin") {
    return new Request("http://localhost:3000/api/account/delete", {
      method: "POST",
      headers: { origin, host: "localhost:3000", "x-forwarded-host": origin.slice(8), "sec-fetch-site": site },
    });
  }
  expect((await POST(throughTunnel(tunnelOrigin))).status).toBe(401);
  expect((await POST(throughTunnel("https://other-tunnel.example"))).status).toBe(403);
  expect((await POST(throughTunnel(tunnelOrigin, "cross-site"))).status).toBe(403);
});

it("accepts the tunnel rewrite of Origin to its HTTP loopback upstream", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", tunnelOrigin);
  const forwarded = (host: string, origin = "http://localhost:3000", site = "same-origin") =>
    new Request("https://localhost:3000/api/account/delete", {
      method: "POST",
      headers: { host: "localhost:3000", origin, "x-forwarded-host": host, "sec-fetch-site": site },
    });
  expect((await POST(forwarded(tunnelHost))).status).toBe(401);
  expect((await POST(forwarded("other-tunnel.example"))).status).toBe(403);
  expect((await POST(forwarded(tunnelHost, "https://other.example"))).status).toBe(403);
  expect((await POST(forwarded(tunnelHost, "http://localhost:3000", "cross-site"))).status).toBe(403);
});

it("stops before touching billing or deleting when the session is too old", async () => {
  rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: false });
  const response = await POST(request());
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "RECENT_SIGN_IN_REQUIRED" });
  expect(maybeSingle).not.toHaveBeenCalled();
  expect(rpc.mock.calls.map(([name]) => name)).toEqual([
    "claim_billing_lock", "authorize_billing_account_deletion", "release_billing_lock",
  ]);
});

it("requires exclusive billing access and releases the lock after a failed cancellation", async () => {
  rpc.mockResolvedValueOnce({ data: false });
  expect((await POST(request())).status).toBe(409);
  expect(rpc).toHaveBeenCalledTimes(1);

  rpc.mockClear();
  maybeSingle.mockResolvedValue({ data: { paddle_customer_id: "ctm_test" } });
  list.mockImplementation(async function* (path: string) {
    if (path.startsWith("/subscriptions")) yield { id: "sub_test", status: "active" };
  });
  post.mockRejectedValue(new Error("Paddle unavailable"));
  expect((await POST(request())).status).toBe(502);
  expect(post).toHaveBeenCalledWith("/subscriptions/sub_test/cancel", { effective_from: "immediately" });
  expect(rpc.mock.calls.map(([name]) => name)).toEqual([
    "claim_billing_lock", "authorize_billing_account_deletion", "release_billing_lock",
  ]);
});
