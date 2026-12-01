import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/action", () => ({ requireActionUser: vi.fn(async () => ({ error: { code: "UNAUTHORIZED", message: "x" } })) }));
vi.mock("@/lib/workspace/server", () => ({ resolveActiveWorkspace: vi.fn() }));
vi.mock("@/lib/ingredients/excel-import-server", () => ({
  applyImportPlan: vi.fn(), loadImportContext: vi.fn(), planFromTable: vi.fn(), readImportFile: vi.fn(),
}));

import { POST } from "./route";

describe("POST /api/ingredients/import", () => {
  it("rejects a foreign Origin before auth work", async () => {
    const res = await POST(new Request("http://localhost/api/ingredients/import", { method: "POST", headers: { Origin: "https://evil.test" } }));
    expect(res.status).toBe(403);
  });

  it("requires a session", async () => {
    const res = await POST(new Request("http://localhost/api/ingredients/import", { method: "POST", headers: { Origin: "http://localhost" } }));
    expect(res.status).toBe(401);
  });

  it("rejects oversized bodies early", async () => {
    const res = await POST(new Request("http://localhost/api/ingredients/import", {
      method: "POST",
      headers: { Origin: "http://localhost", "content-length": String(7 * 1024 * 1024) },
    }));
    expect(res.status).toBe(413);
  });
});
