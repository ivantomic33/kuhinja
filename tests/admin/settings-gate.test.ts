import { describe, expect, it } from "vitest";
import { gateBlocks, type RequestGate } from "@/lib/admin/gate";
import { DEFAULT_PUBLIC_SETTINGS, parsePublicSettings } from "@/lib/admin/settings";

describe("public settings", () => {
  it("defaults to everything open when the RPC is missing", () => {
    expect(parsePublicSettings(null)).toEqual(DEFAULT_PUBLIC_SETTINGS);
  });
  it("treats an expired confirmation-off as on again", () => {
    const past = parsePublicSettings({ email_confirmation_required: false, email_confirmation_resume_at: "2000-01-01T00:00:00Z" });
    expect(past.emailConfirmationRequired).toBe(true);
    const future = parsePublicSettings({ email_confirmation_required: false, email_confirmation_resume_at: "2999-01-01T00:00:00Z" });
    expect(future.emailConfirmationRequired).toBe(false);
    const noEnd = parsePublicSettings({ email_confirmation_required: false });
    expect(noEnd.emailConfirmationRequired).toBe(true);
  });
  it("parses switches", () => {
    const s = parsePublicSettings({ login_enabled: false, signup_enabled: false, maintenance: { enabled: true, title: "T" } });
    expect(s).toMatchObject({ loginEnabled: false, signupEnabled: false, maintenance: { enabled: true, title: "T", message: null } });
  });
});

describe("request gate", () => {
  const base: RequestGate = { maintenance: false, loginEnabled: true, isAdmin: false, suspended: false, banners: [], available: true };
  it("blocks suspended always and maintenance for non-admins", () => {
    expect(gateBlocks(base)).toBeNull();
    expect(gateBlocks({ ...base, suspended: true, isAdmin: true })).toBe("suspended");
    expect(gateBlocks({ ...base, maintenance: true })).toBe("maintenance");
    expect(gateBlocks({ ...base, maintenance: true, isAdmin: true })).toBeNull();
  });
});

describe("gate banners", () => {
  it("drops external/protocol-relative links from banners", async () => {
    const { getRequestGate } = await import("@/lib/admin/gate");
    const rpc = async () => ({
      data: {
        maintenance: false,
        is_admin: false,
        suspended: false,
        banners: [
          { id: "1", body: "a", kind: "info", link: "/uvoz-kase", ends_at: "x" },
          { id: "2", body: "b", kind: "info", link: "https://evil.example", ends_at: "x" },
          { id: "3", body: "c", kind: "info", link: "//evil.example", ends_at: "x" },
        ],
      },
      error: null,
    });
    const gate = await getRequestGate({ rpc } as never, "pro");
    expect(gate.banners.map((b) => b.link)).toEqual(["/uvoz-kase", null, null]);
  });
  it("fails open when the RPC is not deployed", async () => {
    const { getRequestGate } = await import("@/lib/admin/gate");
    const rpc = async () => ({ data: null, error: { code: "PGRST202", message: "missing" } });
    const gate = await getRequestGate({ rpc } as never, "free");
    expect(gate).toMatchObject({ suspended: false, maintenance: false, available: false });
  });
});
