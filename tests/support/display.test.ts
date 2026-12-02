import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { TicketDesk } from "@/components/support/TicketDesk";
import { AdminBottomNav, AdminSideNav } from "@/components/admin/AdminNav";
import { adminNavFor, mobileNavFor } from "@/lib/admin/roles";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/tiketi" }));

vi.mock("@/components/support/TicketForms", () => ({
  TicketForm: () => null,
  MarkRepliesRead: () => null,
  ResolveTicket: () => null,
}));

it("renders Support as the author and escapes message content", () => {
  const ticket = { id: "ticket", subject: "Problem sa receptom", updated_at: "2026-12-01T10:00:00Z" };
  const html = renderToStaticMarkup(createElement(TicketDesk, {
    rows: [ticket], selected: ticket, requestedId: ticket.id, page: 1, hasMore: false, messagesPage: 1,
    messages: { hasMore: false, rows: [{
      id: "reply", sender: "support", body: "<b>Hvala na prijavi.</b>", created_at: ticket.updated_at, read_at: null,
    }] },
  }));
  expect(html).toMatch(/<strong[^>]*>Support<\/strong>/);
  expect(html).toContain("&lt;b&gt;Hvala na prijavi.&lt;/b&gt;");
});

it("shows the sender and problem preview in the admin inbox", () => {
  const ticket = {
    id: "ticket", subject: "Recept", updated_at: "2026-12-01T10:00:00Z",
    sender_name: "Ana Anić", sender_email: "ana@example.test", problem_preview: "Recept se ne čuva.", status: "waiting_support" as const,
  };
  const html = renderToStaticMarkup(createElement(TicketDesk, {
    staff: true, rows: [ticket], selected: null, requestedId: null, page: 1, hasMore: false, messagesPage: 1, messages: null,
  }));
  expect(html).toContain("Ana Anić · ana@example.test");
  expect(html).toContain("Recept se ne čuva.");
  expect(html).toContain("Čeka podršku");
  // Admin's global .grid lays out children across twelve columns.
  expect(html).not.toMatch(/class="[^"]*\bgrid\b/);
  expect(html).toContain('class="sp-desk"');
});

it("shows the waiting ticket count in desktop navigation and the mobile menu", () => {
  const desktop = renderToStaticMarkup(createElement(AdminSideNav, {
    items: adminNavFor("support"), flags: {}, waitingTickets: 3, roleLabel: "Podrška", name: "Test", email: null, initials: "T",
  }));
  const mobile = renderToStaticMarkup(createElement(AdminBottomNav, {
    ...mobileNavFor("support"), flags: {}, waitingTickets: 3,
  }));
  for (const html of [desktop, mobile]) {
    expect(html).toContain('aria-label="Čeka odgovor: 3">3</span>');
  }
});
