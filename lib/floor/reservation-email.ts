import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, sendResendEmail } from "@/lib/email/resend";
import { formatSlot } from "@/lib/floor/layout";
import { getSeoSiteUrl } from "@/lib/seo/site";

export type ReservationMail = {
  venue: string;
  table: string;
  seats: number;
  startsAt: string;
  guests: number;
  email: string;
  phone: string;
  note: string;
};

type Mail = { to: string[]; subject: string; title: string; rows: [string, string][]; link?: [string, string]; replyTo?: string };

/** Never throws: a failed email must not fail the reservation. */
async function sendMail(tag: string, m: Mail) {
  const text = `${m.title}\n\n${m.rows.map(([k, v]) => `${k}: ${v}`).join("\n")}${m.link ? `\n\n${m.link[0]}: ${m.link[1]}` : ""}`;
  const html = `<p><strong>${escapeHtml(m.title)}</strong></p>${m.rows
    .map(([k, v]) => `<p>${escapeHtml(k)}: <strong>${escapeHtml(v)}</strong></p>`)
    .join("")}${m.link ? `<p><a href="${escapeHtml(m.link[1])}">${escapeHtml(m.link[0])}</a></p>` : ""}`;
  await sendResendEmail(tag, {
    from: process.env.RESERVATION_EMAIL_FROM?.trim() || process.env.REVIEW_ALERT_EMAIL_FROM?.trim(),
    to: m.to,
    replyTo: m.replyTo,
    subject: m.subject,
    text,
    html,
  });
}

async function ownerEmails(admin: SupabaseClient, workspaceId: string): Promise<string[]> {
  const { data: members } = await admin
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", workspaceId)
    .in("role", ["owner", "manager"])
    .limit(5);
  const users = await Promise.all(((members ?? []) as { user_id: string }[])
    .map((member) => admin.auth.admin.getUserById(member.user_id)));
  return [...new Set(users.flatMap(({ data }) => data.user?.email ? [data.user.email] : []))];
}

/**
 * Step 1: the guest confirms their address. No Reply-To and no guest-typed note:
 * the mail must not leak the owner's address or carry text a stranger wrote.
 */
export async function emailReservationVerify(r: Omit<ReservationMail, "note" | "phone">, confirmUrl: string) {
  await sendMail("reservation:verify-email", {
    to: [r.email],
    subject: `Potvrdi rezervaciju: ${r.venue}, sto ${r.table}`,
    title: `Potvrdi rezervaciju u lokalu ${r.venue} u narednih 15 minuta. Ako je nisi ti tražio, ignoriši ovaj email.`,
    rows: [["Termin", formatSlot(r.startsAt)], ["Gosti", String(r.guests)], ["Sto", `${r.table} (${r.seats} mesta)`]],
    link: ["Potvrdi rezervaciju", confirmUrl],
  });
}

/** Step 2, after the guest confirmed: owner + managers get the details. */
export async function emailReservationOwner(admin: SupabaseClient, workspaceId: string, r: ReservationMail) {
  const owners = await ownerEmails(admin, workspaceId);
  if (owners.length === 0) return;
  await sendMail("reservation:email", {
    to: owners,
    replyTo: r.email,
    subject: `Nova rezervacija: sto ${r.table} — ${r.venue}`,
    title: `Nova rezervacija u lokalu ${r.venue}`,
    rows: [["Termin", formatSlot(r.startsAt)], ["Gosti", String(r.guests)], ["Sto", `${r.table} (${r.seats} mesta)`], ["Email", r.email], ["Telefon", r.phone], ["Napomena", r.note || "—"]],
    link: ["Potvrdi ili odbij", `${getSeoSiteUrl()}/stolovi?tab=rezervacije`],
  });
}

type GuestNotice = { venue: string; table: string; email: string; startsAt: string };

/** Owner confirmed: tell the guest. */
export async function emailReservationConfirmed(r: GuestNotice) {
  await sendMail("reservation:confirm-email", {
    to: [r.email],
    subject: `Rezervacija potvrđena: ${r.venue}, sto ${r.table}`,
    title: `Lokal ${r.venue} je potvrdio tvoju rezervaciju.`,
    rows: [["Termin", formatSlot(r.startsAt)], ["Sto", r.table]],
  });
}

/** Owner rejected or cancelled: tell the guest. */
export async function emailReservationCancelled(r: GuestNotice & { rejected: boolean }) {
  await sendMail("reservation:cancel-email", {
    to: [r.email],
    subject: `Rezervacija ${r.rejected ? "odbijena" : "otkazana"}: ${r.venue}, sto ${r.table}`,
    title: `Lokal ${r.venue} je ${r.rejected ? "odbio" : "otkazao"} tvoju rezervaciju stola ${r.table}.`,
    rows: [["Termin", formatSlot(r.startsAt)], ["Sto", r.table]],
    link: ["Rezerviši drugi sto", `${getSeoSiteUrl()}/rezervacije`],
  });
}
