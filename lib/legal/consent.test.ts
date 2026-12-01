import type { User } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { createAdminClient } from "@/lib/supabase/admin";
import { persistPendingLegalConsent } from "./consent";

const userId = "11111111-1111-4111-8111-111111111111";
const pending = { terms: "0.2.0-draft", privacy: "0.2.0-draft", acceptedAt: "2026-11-30T22:00:00.000Z" };
const user = (legal_consent: unknown) => ({ id: userId, user_metadata: { legal_consent } }) as unknown as User;

function client(result: { error: { code: string; message?: string } | null }, authUser: User | null = user(pending)) {
  const upsert = vi.fn(async () => result);
  const updateUser = vi.fn(async () => ({ error: null }));
  const getUser = vi.fn(async () => ({ data: { user: authUser }, error: authUser ? null : { message: "no session" } }));
  const supabase = { from: vi.fn(() => ({ upsert })), auth: { getUser, updateUser } };
  return { supabase: supabase as never, upsert, updateUser, getUser };
}

let log: { mock: { calls: unknown[][] }; mockRestore: () => void };
beforeEach(() => {
  vi.mocked(createAdminClient).mockReset();
  log = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => log.mockRestore());

it("does nothing when no acceptance is pending", async () => {
  const c = client({ error: null });
  await expect(persistPendingLegalConsent(c.supabase, user(null))).resolves.toBe(true);
  expect(c.upsert).not.toHaveBeenCalled();
});

it("stores terms + privacy with the user session and clears the metadata", async () => {
  const c = client({ error: null });
  await expect(persistPendingLegalConsent(c.supabase, user(pending))).resolves.toBe(true);
  expect(c.upsert).toHaveBeenCalledWith([
    { user_id: userId, document: "terms", version: "0.2.0-draft", accepted_at: pending.acceptedAt },
    { user_id: userId, document: "privacy", version: "0.2.0-draft", accepted_at: pending.acceptedAt },
  ], { onConflict: "user_id,document,version", ignoreDuplicates: true });
  expect(c.updateUser).toHaveBeenCalledWith({ data: { legal_consent: null } });
});

it("rejects malformed metadata and logs only field paths", async () => {
  const c = client({ error: null });
  await expect(persistPendingLegalConsent(c.supabase, user({ ...pending, marketing: null, secret: "x" }))).resolves.toBe(false);
  expect(c.upsert).not.toHaveBeenCalled();
  const line = log.mock.calls[0]?.join(" ") ?? "";
  expect(line).toContain("INVALID_PENDING_CONSENT");
  expect(line).toContain("marketing:invalid_type");
  expect(line).not.toContain("0.2.0-draft");
});

it("on 42501 retries with the admin client for the verified user", async () => {
  const c = client({ error: { code: "42501", message: "permission denied for table legal_consents" } });
  const adminUpsert = vi.fn(async () => ({ error: null }));
  vi.mocked(createAdminClient).mockReturnValue({ from: () => ({ upsert: adminUpsert }) } as never);
  await expect(persistPendingLegalConsent(c.supabase, user(pending))).resolves.toBe(true);
  expect(adminUpsert).toHaveBeenCalledOnce();
  expect(c.updateUser).toHaveBeenCalledOnce();
});

it("fails closed and logs why when the server key is missing", async () => {
  const c = client({ error: { code: "42501", message: "permission denied for table legal_consents" } });
  vi.mocked(createAdminClient).mockImplementation(() => { throw new Error("Missing Supabase admin environment variables."); });
  await expect(persistPendingLegalConsent(c.supabase, user(pending))).resolves.toBe(false);
  const lines = log.mock.calls.map((call: unknown[]) => call.join(" "));
  expect(lines).toContain("Could not retry registration consent on the server Missing Supabase admin environment variables.");
  expect(lines).toContain("Could not store registration consent 42501 permission denied for table legal_consents");
  expect(c.updateUser).not.toHaveBeenCalled();
});

it("does not use the admin client when the session cannot be re-verified", async () => {
  const c = client({ error: { code: "42501" } }, null);
  await expect(persistPendingLegalConsent(c.supabase, user(pending))).resolves.toBe(false);
  expect(createAdminClient).not.toHaveBeenCalled();
  expect(log.mock.calls.map((call: unknown[]) => call.join(" "))).toContain("Could not retry registration consent on the server AUTH_RECHECK_FAILED");
});

it("does not retry other database errors (e.g. missing table)", async () => {
  const c = client({ error: { code: "PGRST205", message: "Could not find the table 'public.legal_consents' in the schema cache" } });
  await expect(persistPendingLegalConsent(c.supabase, user(pending))).resolves.toBe(false);
  expect(createAdminClient).not.toHaveBeenCalled();
  expect(log.mock.calls[0]?.slice(0, 2)).toEqual(["Could not store registration consent", "PGRST205"]);
});
