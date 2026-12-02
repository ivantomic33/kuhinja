import { beforeEach, describe, expect, it, vi } from "vitest";

const { hitRateLimit, paddleClient, customerSubscriptions, maybeSingle } = vi.hoisted(() => ({
  hitRateLimit: vi.fn(),
  paddleClient: vi.fn(),
  customerSubscriptions: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  hitRateLimit,
}));
vi.mock("@/lib/billing/paddle-server", () => ({ paddleClient }));
vi.mock("@/supabase/functions/_shared/paddle-checkout", () => ({ customerSubscriptions }));
vi.mock("@/lib/supabase/admin", () => {
  const chain = { select: () => chain, eq: () => chain, in: () => chain, limit: () => chain, maybeSingle };
  return { createAdminClient: () => ({ from: () => chain }) };
});

import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";
import { PADDLE_SYNC_LIMIT } from "@/lib/security/rate-limit";
import { NORMATIVI_MAX_RANGE_DAYS, normativiDataQuerySchema, normativiExportQuerySchema } from "@/lib/normativi/schemas";

describe("Paddle sync throttle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    maybeSingle
      .mockResolvedValueOnce({ data: { paddle_customer_id: "ctm_1" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
  });

  it("does not call Paddle once the per-user budget is used up", async () => {
    hitRateLimit.mockResolvedValue(false);
    expect(await syncPaddleSubscriptionForUser("u1")).toBe(false);
    expect(hitRateLimit).toHaveBeenCalledWith(PADDLE_SYNC_LIMIT, "u1");
    expect(paddleClient).not.toHaveBeenCalled();
  });

  it("calls Paddle while under the budget", async () => {
    hitRateLimit.mockResolvedValue(true);
    customerSubscriptions.mockImplementation(async function* () {});
    expect(await syncPaddleSubscriptionForUser("u1")).toBe(false);
    expect(paddleClient).toHaveBeenCalledOnce();
  });
});

describe("normativi date range", () => {
  const venueId = "4f8b1c2e-9a3d-4e5f-8b7a-1c2d3e4f5a6b";

  it("accepts up to the maximum range", () => {
    expect(normativiDataQuerySchema.safeParse({ venueId, from: "2026-01-01", to: "2026-12-31" }).success).toBe(true);
    expect(NORMATIVI_MAX_RANGE_DAYS).toBeGreaterThanOrEqual(366);
  });

  it("rejects ranges that are too long, reversed or with impossible dates", () => {
    for (const query of [
      { venueId, from: "2000-01-01", to: "2026-12-31" },
      { venueId, from: "2026-12-31", to: "2026-01-01" },
      { venueId, from: "2026-02-30", to: "2026-03-01" },
      { venueId, from: "1900-01-01", to: "1900-01-02" },
    ]) {
      expect(normativiDataQuerySchema.safeParse(query).success, JSON.stringify(query)).toBe(false);
    }
  });

  it("applies the same limit to exports", () => {
    const base = { venueId, format: "xlsx", recipeIds: [venueId], includeSales: false, to: "2026-12-31" };
    expect(normativiExportQuerySchema.safeParse({ ...base, from: "2026-01-01" }).success).toBe(true);
    expect(normativiExportQuerySchema.safeParse({ ...base, from: "2020-01-01" }).success).toBe(false);
  });
});
