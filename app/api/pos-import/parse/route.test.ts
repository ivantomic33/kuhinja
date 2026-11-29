import { beforeEach, describe, expect, it, vi } from "vitest";

const requireActionUser = vi.fn();
const requireWorkspaceMember = vi.fn();
const rpc = vi.fn();

vi.mock("@/lib/server/action", () => ({
  requireActionUser: () => requireActionUser(),
}));

vi.mock("@/lib/workspace/server", () => ({
  requireWorkspaceMember: (
    ...args: unknown[]
  ) => requireWorkspaceMember(...args),
}));

describe("POST /api/pos-import/parse", () => {
  beforeEach(() => {
    vi.resetModules();
    requireActionUser.mockReset();
    requireWorkspaceMember.mockReset();
    rpc.mockReset();
  });

  it("rejects foreign Origin before auth work", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      new Request("http://localhost/api/pos-import/parse", {
        method: "POST",
        headers: { Origin: "https://evil.test" },
      }),
    );
    expect(res.status).toBe(403);
    expect(requireActionUser).not.toHaveBeenCalled();
  });

  it("rejects oversized multipart early via content-length", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      new Request("http://localhost/api/pos-import/parse", {
        method: "POST",
        headers: {
          Origin: "http://localhost",
          "content-length": String(6 * 1024 * 1024),
        },
      }),
    );
    expect(res.status).toBe(413);
  });

  it("returns parsed rows for an allowed workspace", async () => {
    requireActionUser.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
    });
    requireWorkspaceMember.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
      workspaceId: "11111111-1111-1111-1111-111111111111",
      name: "Test",
      role: "owner",
    });
    rpc.mockResolvedValue({ data: true });

    const { POST } = await import("./route");
    const csv = "Artikal;Količina;Iznos\nKafa;2;300\n";
    const form = new FormData();
    form.set(
      "file",
      new File([csv], "dnevni.csv", { type: "text/csv" }),
    );
    form.set("workspaceId", "11111111-1111-1111-1111-111111111111");
    form.set("format", "auto");

    const res = await POST(
      new Request("http://localhost/api/pos-import/parse", {
        method: "POST",
        headers: { Origin: "http://localhost" },
        body: form,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.fileName).toBe("dnevni.csv");
    expect(body.sha256).toHaveLength(64);
    expect(body.rows).toEqual([
      { name: "Kafa", quantity: 2, amount: 300, sourceRows: 1 },
    ]);
    expect(body.totals.rowCount).toBe(1);
  });

  it("rejects unsupported extension", async () => {
    requireActionUser.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
    });
    requireWorkspaceMember.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
      workspaceId: "11111111-1111-1111-1111-111111111111",
      name: "Test",
      role: "owner",
    });
    rpc.mockResolvedValue({ data: true });

    const { POST } = await import("./route");
    const form = new FormData();
    form.set(
      "file",
      new File(["nope"], "report.pdf", { type: "application/pdf" }),
    );

    const res = await POST(
      new Request("http://localhost/api/pos-import/parse", {
        method: "POST",
        headers: { Origin: "http://localhost" },
        body: form,
      }),
    );
    expect(res.status).toBe(415);
  });

  it("rejects legacy .xls with a clear Serbian message", async () => {
    requireActionUser.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
    });
    requireWorkspaceMember.mockResolvedValue({
      user: { id: "u1" },
      supabase: { rpc },
      workspaceId: "11111111-1111-1111-1111-111111111111",
      name: "Test",
      role: "owner",
    });
    rpc.mockResolvedValue({ data: true });

    const { posImportSr } = await import("@/lib/i18n/pos-import");
    const { POST } = await import("./route");
    const form = new FormData();
    form.set(
      "file",
      new File(["nope"], "promet.xls", { type: "application/vnd.ms-excel" }),
    );
    form.set("workspaceId", "11111111-1111-1111-1111-111111111111");

    const res = await POST(
      new Request("http://localhost/api/pos-import/parse", {
        method: "POST",
        headers: { Origin: "http://localhost" },
        body: form,
      }),
    );
    expect(res.status).toBe(415);
    const body = await res.json();
    expect(body.error).toMatchObject({
      code: "XLS_NOT_SUPPORTED",
      message: posImportSr.errorXls,
    });
  });
});
