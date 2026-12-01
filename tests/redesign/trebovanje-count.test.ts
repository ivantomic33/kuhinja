import { expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";

// QA W-07 / D26: the Trebovanje nav badge and the Tabla card footer read one shared count
// (ispod minimuma + nestalo + zahtevi kuvara na čekanju).
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/workspace/server", () => ({
  resolveActiveWorkspace: async () => ({ workspaceId: "ws", name: "Kafana Primer", role: "owner" }),
  requirePageRole: async () => null,
}));

const responses: Record<string, { data: unknown[]; count?: number }> = {
  venues: { data: [{ id: "venue", name: "Kafana Primer", workspace_id: "ws" }], count: 1 },
  stock_levels: {
    data: [
      { id: "l1", ingredient_id: "bun", qty: 18, min_qty: 40, used_today: 0, used_on: null, ingredients: { name: "Lepinja", unit: "kom" } },
      { id: "l2", ingredient_id: "onion", qty: 0, min_qty: 2, used_today: 0, used_on: null, ingredients: { name: "Luk crni", unit: "kg" } },
      { id: "l3", ingredient_id: "kajmak", qty: 1.1, min_qty: 1, used_today: 0, used_on: null, ingredients: { name: "Kajmak", unit: "kg" } },
    ],
  },
  stock_requests: { data: [{ ingredient_id: "kajmak" }] },
};

vi.mocked(createClient).mockImplementation(async () => ({
  from(table: string) {
    const query = {
      select: () => query, order: () => query, limit: () => query, in: () => query, eq: () => query,
      gte: () => query, lt: () => query, maybeSingle: () => query,
      then(onFulfilled: (response: unknown) => unknown, onRejected?: (error: unknown) => unknown) {
        return Promise.resolve(responses[table] ?? { data: [] }).then(onFulfilled, onRejected);
      },
    };
    return query;
  },
  rpc: async () => ({ data: [] }),
}) as unknown as Awaited<ReturnType<typeof createClient>>);

it("gives the nav badge and the Tabla Trebovanje footer the same number", async () => {
  const { loadShellContext } = await import("@/lib/layout/shell-data");
  const { loadDashboard } = await import("@/lib/dashboard/load");
  const supabase = await createClient();
  const shell = await loadShellContext(supabase, { userId: "u", email: null, metadataName: null, plan: "pro", isAdmin: false });
  const { data } = await loadDashboard({ supabase, user: Promise.resolve({ email: null, user_metadata: {} }), plan: Promise.resolve("pro") });
  // Lepinja (ispod minimuma) + Luk crni (nestalo) + Kajmak (zahtev) = 3, not only the 2 below minimum.
  expect(shell.trebovanjeCount).toBe(3);
  expect(data.trebovanjeCount).toBe(shell.trebovanjeCount);
});
