import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { loadCookTrebovanje } from "./load";

function fakeSupabase(rpcData: Record<string, unknown[]>) {
  const venueQuery = {
    select: () => venueQuery,
    eq: () => venueQuery,
    order: () => venueQuery,
    limit: async () => ({ data: [{ id: "v1" }], error: null }),
  };
  return {
    from: vi.fn(() => venueQuery),
    rpc: vi.fn(async (name: string) => ({ data: rpcData[name] ?? [], error: null })),
  };
}

describe("loadCookTrebovanje (§6.3: cook RPCs only, allow-listed fields)", () => {
  it("never passes money keys through, even if an RPC returned them", async () => {
    const supabase = fakeSupabase({
      cook_ingredient_options: [{ id: "i1", name: "Mleko", unit: "l", price: 123 }],
      cook_my_requests: [{
        id: "r1", ingredient_name: "Mleko", qty: 2, unit: "l", needed_by: "za_vikend", reason: null,
        status: "naruceno", created_at: "2026-12-01T08:00:00Z", purchase_order_number: 7, unit_cost: 99,
      }],
      cook_shortages: [
        { ingredient_id: "i1", name: "Mleko", unit: "l", qty: 1, min_qty: 4, status: "nisko", price: 5 },
        { ingredient_id: "i1", name: "Mleko", unit: "l", qty: 2, min_qty: null, status: "zahtev" },
      ],
    });
    const data = await loadCookTrebovanje(supabase as never, "w1");
    expect(JSON.stringify(data)).not.toMatch(/price|cost|123|99/);
    expect(data.requests[0]).toMatchObject({ status: "naruceno", purchaseOrderNumber: "7", neededBy: "za_vikend" });
    expect(data.shortages.map((s) => s.qty)).toEqual([3, 2]);
    expect(supabase.rpc.mock.calls.map((c) => c[0]).sort()).toEqual(["cook_ingredient_options", "cook_my_requests", "cook_shortages"]);
  });
});
