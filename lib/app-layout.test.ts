import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import ProtectedAppShell from "@/components/layout/ProtectedAppShell";
import type { ShellContext } from "@/components/layout/shell-types";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { resolvePlanDetails } from "@/lib/supabase/plan";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

const { tables, rows } = vi.hoisted(() => ({
  tables: [] as string[],
  rows: {} as Record<string, { data: unknown; count?: number; error: null }>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async () => ({ data: null, error: null }),
    from: (table: string) => {
      tables.push(table);
      const result = rows[table] ?? { data: null, error: null };
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => Promise.resolve({ ...result, data: Array.isArray(result.data) ? result.data : [] }),
        maybeSingle: () => Promise.resolve(result),
      };
      return query;
    },
  }),
  getServerUser: async () => ({ id: "account-1", email: "kuvar@example.com" }),
}));
vi.mock("@/lib/legal/consent", () => ({ hasRequiredConsents: async () => true }));
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => ({ id: "account-1", email: "kuvar@example.com", app_metadata: {}, user_metadata: {} }),
}));
vi.mock("@/lib/admin/gate", () => ({
  getRequestGate: async () => ({ isAdmin: false, banners: [] }),
  gateBlocks: () => null,
}));
vi.mock("@/lib/supabase/plan-server", () => ({ getPlanDetails: vi.fn() }));
vi.mock("@/lib/workspace/server", () => ({ resolveActiveWorkspace: vi.fn() }));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children, shell }: { children: ReactNode; shell: ShellContext }) =>
    createElement("main", { "data-shell": JSON.stringify(shell) }, children),
}));

const shellOf = (html: string): ShellContext =>
  JSON.parse(html.match(/data-shell="([^"]*)"/)![1]!.replaceAll("&quot;", '"'));

beforeEach(() => {
  tables.length = 0;
  for (const key of Object.keys(rows)) delete rows[key];
});

it("resolves role, venue and profile name server-side for the shell (no sidebar recipe count)", async () => {
  vi.mocked(getPlanDetails).mockResolvedValue(resolvePlanDetails("free"));
  vi.mocked(resolveActiveWorkspace).mockResolvedValue({ workspaceId: "ws-1", role: "cook" } as never);
  rows.profiles = { data: { full_name: "Kuvar Test" }, error: null };
  rows.venues = { data: [{ name: "Lokal A" }], count: 1, error: null };

  const html = renderToStaticMarkup(await ProtectedAppShell({ children: "Page contents" }));
  expect(html).toContain("Page contents");
  expect(shellOf(html)).toMatchObject({
    role: "cook",
    roleLabel: "Kuvar",
    venueName: "Lokal A",
    venueCount: 1,
    displayName: "Kuvar Test",
    initials: "KT",
    plan: "free",
    trebovanjeCount: null,
  });
  expect(tables).not.toContain("recipes");
});

it("falls back to neutral labels without a membership", async () => {
  vi.mocked(getPlanDetails).mockResolvedValue(resolvePlanDetails("pro"));
  vi.mocked(resolveActiveWorkspace).mockResolvedValue(null);

  const html = renderToStaticMarkup(await ProtectedAppShell({ children: "Page contents" }));
  expect(shellOf(html)).toMatchObject({ role: "owner", venueName: null, venueCount: 0, displayName: "kuvar@example.com" });
  expect(tables).not.toContain("venues");
});
