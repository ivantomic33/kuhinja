import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import {
  MESSAGES_PER_PAGE,
  TICKETS_PER_PAGE,
  type StaffSupportTicket,
  type SupportMessage,
  type SupportTicket,
  type TicketStatus,
} from "./tickets";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Search = Record<string, string | string[] | undefined>;

function pageNumber(value: Search[string]) {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

export function readSupportSearch(search: Search) {
  const id = z.string().uuid().safeParse(search.tiket);
  return {
    id: id.success ? id.data : null,
    page: pageNumber(search.strana),
    messagesPage: pageNumber(search.poruke),
    /** User side: `?novi=1` opens the new-ticket view. */
    compose: search.novi === "1",
  };
}

function findTicket<T extends SupportTicket>(query: T[], id: string | null) {
  return id ? query.find((ticket) => ticket.id === id) ?? null : null;
}

export async function loadSupportTickets(supabase: Supabase, userId: string, search: ReturnType<typeof readSupportSearch>) {
  const offset = (search.page - 1) * TICKETS_PER_PAGE;
  const result = await supabase.from("support_tickets")
    .select("id, subject, created_at, updated_at, status")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + TICKETS_PER_PAGE);
  if (result.error) return null;
  const rows = result.data as SupportTicket[];
  let selected = findTicket(rows, search.id);
  if (search.id && !selected) {
    const { data, error } = await supabase.from("support_tickets")
      .select("id, subject, created_at, updated_at, status")
      .eq("user_id", userId).eq("id", search.id).maybeSingle();
    if (error) return null;
    selected = data as SupportTicket | null;
  }
  const visible = rows.slice(0, TICKETS_PER_PAGE);
  const { data: unread } = visible.length ? await supabase.rpc("support_ticket_unread_ids", {
    p_ticket_ids: visible.map((ticket) => ticket.id),
  }) : { data: [] };
  return { rows: visible, selected, hasMore: rows.length > TICKETS_PER_PAGE, unreadIds: (unread ?? []) as string[] };
}

export async function loadAdminSupportTickets(supabase: Supabase, search: ReturnType<typeof readSupportSearch>) {
  const offset = (search.page - 1) * TICKETS_PER_PAGE;
  const { data, error } = await supabase.rpc("support_ticket_admin_list", { p_offset: offset });
  if (error) return null;
  const rows = data as StaffSupportTicket[];
  let selected = findTicket(rows, search.id);
  if (search.id && !selected) {
    const { data: selectedRows, error: selectedError } = await supabase.rpc("support_ticket_admin_get", { p_ticket_id: search.id });
    if (selectedError) return null;
    selected = (selectedRows as StaffSupportTicket[])[0] ?? null;
  }
  const visible = rows.slice(0, TICKETS_PER_PAGE);
  const ids = [...new Set([...visible.map((ticket) => ticket.id), ...(selected ? [selected.id] : [])])];
  const statuses = ids.length ? await supabase.from("support_tickets").select("id,status").in("id", ids) : { data: [], error: null };
  if (statuses.error) return null;
  const byId = new Map((statuses.data as { id: string; status: TicketStatus }[]).map((row) => [row.id, row.status]));
  const withStatus = (ticket: StaffSupportTicket) => ({ ...ticket, status: byId.get(ticket.id) });
  return { rows: visible.map(withStatus), selected: selected ? withStatus(selected) : null, hasMore: rows.length > TICKETS_PER_PAGE };
}

export const countAdminSupportTickets = cache(async (supabase: Supabase, status: TicketStatus) => {
  const { count, error } = await supabase.from("support_tickets")
    .select("id", { count: "exact", head: true }).eq("status", status);
  return error ? null : count;
});

export async function loadSupportMessages(supabase: Supabase, id: string, page: number) {
  const offset = (page - 1) * MESSAGES_PER_PAGE;
  const { data, error } = await supabase.from("support_ticket_messages")
    .select("id, sender, body, created_at, read_at").eq("ticket_id", id)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + MESSAGES_PER_PAGE);
  if (error) return null;
  const rows = data as SupportMessage[];
  return { rows: rows.slice(0, MESSAGES_PER_PAGE).reverse(), hasMore: rows.length > MESSAGES_PER_PAGE };
}
