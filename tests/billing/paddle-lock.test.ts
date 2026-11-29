import { beforeEach, expect, it, vi } from "vitest";
import { BillingConflict, withPlanMutation } from "@/lib/billing/paddle-server";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("runs the mutation while the billing lock is held", async () => {
  rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ error: null });
  await expect(withPlanMutation("user-1", async () => "ok")).resolves.toBe("ok");
  expect(rpc).toHaveBeenNthCalledWith(1, "claim_billing_lock", expect.objectContaining({
    p_key: "customer:user-1",
    p_token: expect.any(String),
  }));
  expect(rpc).toHaveBeenNthCalledWith(2, "release_billing_lock", expect.objectContaining({
    p_key: "customer:user-1",
  }));
});

it("signals a busy customer lock", async () => {
  rpc.mockResolvedValue({ data: false, error: null });
  await expect(withPlanMutation("user-1", async () => "ok")).rejects.toBeInstanceOf(BillingConflict);
  expect(rpc).toHaveBeenCalledTimes(1);
});

it("continues checkout when the lock RPC is missing from PostgREST", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
  await expect(withPlanMutation("user-1", async () => "ok")).resolves.toBe("ok");
  expect(rpc).toHaveBeenCalledTimes(1);
});

it("still fails closed for unexpected lock errors", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });
  await expect(withPlanMutation("user-1", async () => "ok")).rejects.toThrow("Billing lock unavailable");
});
