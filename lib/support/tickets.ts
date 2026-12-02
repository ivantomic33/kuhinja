export const SUPPORT_PATH = "/podrska";
export const ADMIN_TICKETS_PATH = "/admin/tiketi";
export const SUBJECT_LIMIT = 120;
export const MESSAGE_LIMIT = 4000;
export const TICKETS_PER_PAGE = 25;
export const MESSAGES_PER_PAGE = 50;

export const TICKET_STATUS_LABEL = {
  waiting_support: "Čeka podršku",
  waiting_user: "Čeka korisnika",
  resolved: "Rešen",
} as const;
export type TicketStatus = keyof typeof TICKET_STATUS_LABEL;

export type SupportTicket = {
  id: string;
  subject: string;
  updated_at: string;
  status?: TicketStatus;
};

export type StaffSupportTicket = SupportTicket & {
  sender_name: string | null;
  sender_email: string | null;
  problem_preview: string | null;
};

export type SupportMessage = {
  id: string;
  sender: "user" | "support";
  body: string;
  created_at: string;
  read_at: string | null;
};

export function unreadSupportLabel(count: number) {
  if (count === 1) return "1 nepročitana poruka od Support";
  if (count > 1) return `Nepročitane poruke od Support: ${count}`;
  return "Podrška";
}
