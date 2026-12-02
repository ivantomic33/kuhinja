import { beforeEach, expect, it, vi } from "vitest";

const { requireActionUser, requireAdminAction, getServerUser, rpc } = vi.hoisted(() => ({
  requireActionUser: vi.fn(),
  requireAdminAction: vi.fn(),
  getServerUser: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/server/action", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/server/action")>(),
  requireActionUser,
}));
vi.mock("@/lib/admin/guard", () => ({ requireAdminAction }));
vi.mock("@/lib/supabase/server", () => ({ getServerUser, createClient: async () => ({ rpc }) }));

import { createSupportTicket, getSupportUnreadCount, markSupportRepliesRead, sendStaffTicketReply, sendUserTicketReply } from "@/lib/support/actions";

const id = "11111111-1111-4111-8111-111111111111";
const session = { supabase: { rpc } };

beforeEach(() => {
  vi.resetAllMocks();
  requireActionUser.mockResolvedValue(session);
  requireAdminAction.mockResolvedValue(session);
  getServerUser.mockResolvedValue({ id });
  rpc.mockResolvedValue({ data: null, error: null });
});

it("creates a ticket from the signed-in session and trims its text", async () => {
  rpc.mockResolvedValue({ data: id, error: null });
  await expect(createSupportTicket({ subject: " Problem ", body: " Opis " })).resolves.toEqual({ data: { id } });
  expect(rpc).toHaveBeenCalledWith("support_ticket_create", { p_subject: "Problem", p_body: "Opis" });
});

it("does not let users supply a sender or write a support reply", async () => {
  await expect(sendUserTicketReply({ ticketId: id, body: "poruka", sender: "support" })).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  expect(rpc).not.toHaveBeenCalled();
  await sendUserTicketReply({ ticketId: id, body: "poruka" });
  expect(rpc).toHaveBeenCalledWith("support_ticket_reply", { p_ticket_id: id, p_body: "poruka", p_as_support: false });
});

it("requires the support admin gate before writing a staff reply", async () => {
  requireAdminAction.mockResolvedValueOnce({ error: { code: "FORBIDDEN", message: "Nemaš pristup." } });
  await expect(sendStaffTicketReply({ ticketId: id, body: "poruka" })).resolves.toMatchObject({ error: { code: "FORBIDDEN" } });
  expect(rpc).not.toHaveBeenCalled();
  expect(requireAdminAction).toHaveBeenCalledWith("support");
  await sendStaffTicketReply({ ticketId: id, body: "poruka" });
  expect(rpc).toHaveBeenCalledWith("support_ticket_reply", { p_ticket_id: id, p_body: "poruka", p_as_support: true });
});

it("marks only explicitly displayed message IDs as read", async () => {
  await markSupportRepliesRead({ ticketId: id, messageIds: [id] });
  expect(rpc).toHaveBeenCalledWith("support_ticket_mark_read", { p_ticket_id: id, p_message_ids: [id] });
});

it("returns the unread count only for an authenticated session", async () => {
  getServerUser.mockResolvedValueOnce(null);
  await expect(getSupportUnreadCount()).resolves.toBeNull();
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: 1, error: null });
  await expect(getSupportUnreadCount()).resolves.toBe(1);
  expect(rpc).toHaveBeenCalledWith("support_ticket_unread_count");
});

it("tells the user when the database rate limit is hit", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "SUPPORT_RATE_LIMITED" } });
  await expect(createSupportTicket({ subject: "Problem", body: "Opis" })).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
  await expect(sendUserTicketReply({ ticketId: id, body: "poruka" })).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
});

it("enforces the ticket and reply limits inside the RPCs, not only in the action", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync("supabase/migrations/20261231130000_support_ticket_limits.sql", "utf8");
  expect(sql).toMatch(/create or replace function public\.support_ticket_create/);
  expect(sql).toMatch(/create or replace function public\.support_ticket_reply/);
  expect(sql).toMatch(/v_last_hour >= 5 or v_last_day >= 20/);
  expect(sql).toMatch(/v_recent >= 30/);
  expect(sql.match(/pg_advisory_xact_lock/g)).toHaveLength(2);
  expect(sql).not.toMatch(/to\s+anon/);
});
