import { beforeEach, describe, expect, it, vi } from "vitest";

const { getClaims, rpc, headers, adminUpdate } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  headers: vi.fn(),
  adminUpdate: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims }, rpc }),
  createAnonClient: () => ({ auth: {} }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { admin: { updateUserById: adminUpdate } } }),
}));

import { grantManualAction, setAccessAction, setMaintenanceAction, suspendAccountAction } from "@/lib/admin/actions";

const USER = "11111111-1111-4111-8111-111111111111";
const TARGET = "22222222-2222-4222-8222-222222222222";
const nowSec = () => Math.floor(Date.now() / 1000);

function signedIn(aal: "aal1" | "aal2", totpAgeSec: number | null) {
  getClaims.mockResolvedValue({
    data: {
      claims: {
        sub: USER,
        role: "authenticated",
        aal,
        amr: totpAgeSec === null ? [{ method: "password", timestamp: nowSec() }] : [{ method: "totp", timestamp: nowSec() - totpAgeSec }],
      },
    },
    error: null,
  });
}

function adminRole(role: string | null) {
  rpc.mockImplementation(async (fn: string) => {
    if (fn === "admin_me") return { data: role ? { role, name: "Admin", email: "a@example.test" } : { role: null }, error: null };
    return { data: null, error: null };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  headers.mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1", "user-agent": "vitest" }));
  adminUpdate.mockResolvedValue({ error: null });
});

const rpcNames = () => rpc.mock.calls.map((c) => c[0]);

describe("admin actions: server-side authorization", () => {
  it("rejects anonymous users before any RPC", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    const r = await setAccessAction({ key: "login", enabled: true, reason: "Ponovo uključeno" });
    expect(r).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects non-admins (no admin RPC with side effects)", async () => {
    signedIn("aal2", 10);
    adminRole(null);
    const r = await setAccessAction({ key: "login", enabled: true, reason: "Ponovo uključeno" });
    expect(r).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(rpcNames()).toEqual(["admin_me"]);
  });

  it("rejects admins without aal2", async () => {
    signedIn("aal1", null);
    adminRole("owner");
    const r = await setAccessAction({ key: "login", enabled: true, reason: "Ponovo uključeno" });
    expect(r).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(rpcNames()).not.toContain("admin_set_access");
  });

  it("support cannot flip owner switches", async () => {
    signedIn("aal2", 10);
    adminRole("support");
    const r = await setMaintenanceAction({ enabled: false, reason: "Održavanje završeno" });
    expect(r).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(rpcNames()).not.toContain("admin_set_maintenance");
  });

  it("dangerous switch needs a fresh TOTP (step-up)", async () => {
    signedIn("aal2", 600);
    adminRole("owner");
    const r = await setAccessAction({ key: "signup", enabled: false, reason: "Talas lažnih naloga", confirmWord: "REGISTRACIJA" });
    expect(r).toMatchObject({ error: { code: "STEP_UP_REQUIRED" } });
    expect(rpcNames()).not.toContain("admin_set_access");
  });

  it("dangerous switch needs the exact type-in word", async () => {
    signedIn("aal2", 30);
    adminRole("owner");
    const r = await setAccessAction({ key: "signup", enabled: false, reason: "Talas lažnih naloga", confirmWord: "registracija" });
    expect(r).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(rpcNames()).not.toContain("admin_set_access");
  });

  it("email confirmation can never be switched off (pre-account takeover)", async () => {
    signedIn("aal2", 30);
    adminRole("owner");
    for (const hours of [1, 6, 24, 168]) {
      const r = await setAccessAction({ key: "confirmation", enabled: false, reason: "Mail kasni", confirmWord: "POTVRDA", hours });
      expect(r).toMatchObject({ error: { code: "FORBIDDEN" } });
    }
    expect(rpc).not.toHaveBeenCalledWith("admin_set_access", expect.anything());
  });

  it("passes reason, IP and user agent to the audited RPC", async () => {
    signedIn("aal2", 30);
    adminRole("owner");
    const r = await setAccessAction({ key: "signup", enabled: false, reason: "Talas lažnih naloga", confirmWord: "REGISTRACIJA" });
    expect(r).toEqual({ data: { ok: true } });
    expect(rpc).toHaveBeenCalledWith("admin_set_access", {
      p_key: "signup",
      p_enabled: false,
      p_reason: "Talas lažnih naloga",
      p_hours: null,
      p_ip: "203.0.113.5",
      p_user_agent: "vitest",
    });
  });

  it("requires a reason", async () => {
    signedIn("aal2", 30);
    adminRole("owner");
    const r = await setAccessAction({ key: "login", enabled: true, reason: " " });
    expect(r).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects unknown fields (no client-supplied role or actor)", async () => {
    signedIn("aal2", 30);
    adminRole("owner");
    const r = await setAccessAction({ key: "login", enabled: true, reason: "ok ok", role: "owner" });
    expect(r).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });

  it("readers cannot grant manual plans", async () => {
    signedIn("aal2", 30);
    adminRole("reader");
    const r = await grantManualAction({ userId: TARGET, plan: "pro", duration: "30d", date: null, reason: "Pilot dogovor" });
    expect(r).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(rpcNames()).not.toContain("admin_grant_manual");
  });

  it("suspension bans members only after the SQL check succeeded", async () => {
    signedIn("aal2", 30);
    rpc.mockImplementation(async (fn: string) => {
      if (fn === "admin_me") return { data: { role: "support", name: "S" }, error: null };
      if (fn === "admin_suspend_account") return { data: [TARGET], error: null };
      return { data: null, error: null };
    });
    const r = await suspendAccountAction({ userId: TARGET, reason: "Zloupotreba pozivnica", confirmWord: "SUSPENDUJ" });
    expect(r).toEqual({ data: { members: 1, banFailures: 0 } });
    expect(adminUpdate).toHaveBeenCalledWith(TARGET, { ban_duration: "876000h" });

    adminUpdate.mockClear();
    rpc.mockImplementation(async (fn: string) => {
      if (fn === "admin_me") return { data: { role: "support", name: "S" }, error: null };
      return { data: null, error: { code: "42501", message: "ADMIN_FORBIDDEN" } };
    });
    const denied = await suspendAccountAction({ userId: TARGET, reason: "Zloupotreba pozivnica", confirmWord: "SUSPENDUJ" });
    expect(denied).toMatchObject({ error: {} });
    expect(adminUpdate).not.toHaveBeenCalled();
  });
});
