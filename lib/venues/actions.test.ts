import { beforeEach, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/workspace/server", () => ({ requireWorkspaceMember: vi.fn() }));
vi.mock("@/lib/server/action", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/action")>()),
  requireActionUser: vi.fn(),
}));

import { requireActionUser } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { updateVenueFoodCostTargetAction, updateVenueNameAction } from "./actions";

const venueId = "11111111-1111-4111-8111-111111111111";

function mockUpdate(result: { data: unknown[] | null; error: { code: string } | null }) {
  const calls: { update?: unknown; eq?: unknown[] } = {};
  const query = {
    update: vi.fn((values: unknown) => { calls.update = values; return query; }),
    eq: vi.fn((...args: unknown[]) => { calls.eq = args; return query; }),
    select: vi.fn(async () => result),
  };
  vi.mocked(requireActionUser).mockResolvedValue({
    user: { id: "user" },
    supabase: { from: vi.fn(() => query) },
  } as never);
  return calls;
}

beforeEach(() => vi.clearAllMocks());

it("rejects invalid input before touching auth", async () => {
  const result = await updateVenueFoodCostTargetAction({ venueId, min: 33, max: 30 });
  expect(result).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(requireActionUser).not.toHaveBeenCalled();
});

it("writes only the two target columns of the given venue", async () => {
  const calls = mockUpdate({ data: [{ target_food_cost_min_pct: "27", target_food_cost_max_pct: "31" }], error: null });
  const result = await updateVenueFoodCostTargetAction({ venueId, min: 27, max: 31 });
  expect(calls.update).toEqual({ target_food_cost_min_pct: 27, target_food_cost_max_pct: 31 });
  expect(calls.eq).toEqual(["id", venueId]);
  expect(result).toEqual({ data: { min: 27, max: 31 } });
});

it("maps RLS-denied updates (zero rows or 42501) to FORBIDDEN", async () => {
  mockUpdate({ data: [], error: null });
  expect(await updateVenueFoodCostTargetAction({ venueId, min: 28, max: 32 })).toMatchObject({ error: { code: "FORBIDDEN" } });
  mockUpdate({ data: null, error: { code: "42501" } });
  expect(await updateVenueFoodCostTargetAction({ venueId, min: 28, max: 32 })).toMatchObject({ error: { code: "FORBIDDEN" } });
  mockUpdate({ data: null, error: { code: "XX000" } });
  expect(await updateVenueFoodCostTargetAction({ venueId, min: 28, max: 32 })).toMatchObject({ error: { code: "INTERNAL_ERROR" } });
});

it("requires a signed-in user", async () => {
  vi.mocked(requireActionUser).mockResolvedValue({ error: { code: "UNAUTHORIZED", message: "x" } } as never);
  expect(await updateVenueFoodCostTargetAction({ venueId, min: 28, max: 32 })).toMatchObject({ error: { code: "UNAUTHORIZED" } });
});

function mockRename(result: { data: unknown[] | null; error: { code: string } | null }) {
  const calls: { update?: unknown; eq: unknown[][] } = { eq: [] };
  const query = {
    update: vi.fn((values: unknown) => { calls.update = values; return query; }),
    eq: vi.fn((...args: unknown[]) => { calls.eq.push(args); return query; }),
    select: vi.fn(async () => result),
  };
  vi.mocked(requireWorkspaceMember).mockResolvedValue({
    user: { id: "user" },
    workspaceId: "ws-1",
    role: "manager",
    supabase: { from: vi.fn(() => query) },
  } as never);
  return calls;
}

it("renames a venue of the active workspace (manager+), trimming the name", async () => {
  const calls = mockRename({ data: [{ name: "Kafana Lipa" }], error: null });
  const result = await updateVenueNameAction({ venueId, name: "  Kafana Lipa " });
  expect(requireWorkspaceMember).toHaveBeenCalledWith("manager");
  expect(calls.update).toEqual({ name: "Kafana Lipa" });
  expect(calls.eq).toEqual([["id", venueId], ["workspace_id", "ws-1"]]);
  expect(result).toEqual({ data: { name: "Kafana Lipa" } });
});

it("validates the venue name length (1–80) before auth", async () => {
  expect(await updateVenueNameAction({ venueId, name: "   " })).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(await updateVenueNameAction({ venueId, name: "x".repeat(81) })).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(requireWorkspaceMember).not.toHaveBeenCalled();
});

it("rejects chefs and venues outside the active workspace", async () => {
  vi.mocked(requireWorkspaceMember).mockResolvedValue({ error: { code: "FORBIDDEN", message: "x" } } as never);
  expect(await updateVenueNameAction({ venueId, name: "Lipa" })).toMatchObject({ error: { code: "FORBIDDEN" } });
  mockRename({ data: [], error: null });
  expect(await updateVenueNameAction({ venueId, name: "Lipa" })).toMatchObject({ error: { code: "NOT_FOUND" } });
});
