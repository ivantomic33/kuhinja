import { beforeEach, describe, expect, it, vi } from "vitest";

// P §15.2: a kuvar on the šef settings tabs is redirected to /shift on the server.
const state = vi.hoisted(() => ({ role: "cook" as string }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`REDIRECT ${url}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/lib/workspace/server", async () => {
  const { ROLE_RANK } = await import("@/lib/auth/permissions");
  const PAGE_ROLE_FALLBACK = "/shift";
  return {
    PAGE_ROLE_FALLBACK,
    resolveActiveWorkspace: async () => ({ workspaceId: "w1", name: "Kafana", role: state.role }),
    requirePageRole: async (min: keyof typeof ROLE_RANK, fallback = PAGE_ROLE_FALLBACK) => {
      if (ROLE_RANK[state.role as keyof typeof ROLE_RANK] < ROLE_RANK[min]) throw new Error(`REDIRECT ${fallback}`);
      return { workspaceId: "w1", name: "Kafana", role: state.role };
    },
    getWorkspaceMemberLimit: async () => 3,
    getWorkspaceSeatCount: async () => 1,
  };
});

const pages = {
  "/settings/restoran": () => import("@/app/(app)/settings/restoran/page"),
  "/settings/tim": () => import("@/app/(app)/settings/tim/page"),
  "/settings/paket": () => import("@/app/(app)/settings/paket/page"),
  "/settings/opasna-zona": () => import("@/app/(app)/settings/opasna-zona/page"),
};

describe("šef settings tabs", () => {
  beforeEach(() => { state.role = "cook"; });

  for (const [route, load] of Object.entries(pages)) {
    it(`redirects a kuvar from ${route} to /shift`, async () => {
      const page = (await load()).default as () => Promise<unknown>;
      await expect(page()).rejects.toThrow("REDIRECT /shift");
    });
  }

  it("still sends a non-owner šef from Opasna zona to Moj nalog", async () => {
    state.role = "chef";
    const page = (await pages["/settings/opasna-zona"]()).default as () => Promise<unknown>;
    await expect(page()).rejects.toThrow("REDIRECT /settings/nalog");
  });
});
