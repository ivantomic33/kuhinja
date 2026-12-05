import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, sendResendEmail } from "@/lib/email/resend";
import { getSeoSiteUrl } from "@/lib/seo/site";

export type ReservationMail = { venue: string; table: string; seats: number; email: string; phone: string; note: string };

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
  const emails: string[] = [];
  for (const member of (members ?? []) as { user_id: string }[]) {
    const { data } = await admin.auth.admin.getUserById(member.user_id);
    if (data.user?.email) emails.push(data.user.email);
  }
  return emails;
}

/** New reservation: owner + managers get the details, the guest gets a confirmation. */
export async function emailReservation(admin: SupabaseClient, workspaceId: string, r: ReservationMail) {
  const owners = await ownerEmails(admin, workspaceId);
  const table = `${r.table} (${r.seats} mesta)`;
  await Promise.all([
    owners.length > 0 &&
      sendMail("reservation:email", {
        to: owners,
        replyTo: r.email,
        subject: `Nova rezervacija: sto ${r.table} — ${r.venue}`,
        title: `Nova rezervacija u lokalu ${r.venue}`,
        rows: [["Sto", table], ["Email", r.email], ["Telefon", r.phone], ["Napomena", r.note || "—"]],
        link: ["Otvori rezervacije", `${getSeoSiteUrl()}/stolovi?tab=rezervacije`],
      }),
    sendMail("reservation:guest-email", {
      to: [r.email],
      replyTo: owners[0],
      subject: `Rezervacija primljena: ${r.venue}, sto ${r.table}`,
      title: `Hvala! Tvoja rezervacija u lokalu ${r.venue} je primljena.`,
      rows: [["Sto", table], ["Telefon", r.phone], ["Napomena", r.note || "—"]],
    }),
  ]);
}

/** Owner cancelled: tell the guest. */
export async function emailReservationCancelled(r: { venue: string; table: string; email: string }) {
  await sendMail("reservation:cancel-email", {
    to: [r.email],
    subject: `Rezervacija otkazana: ${r.venue}, sto ${r.table}`,
    title: `Lokal ${r.venue} je otkazao tvoju rezervaciju stola ${r.table}.`,
    rows: [["Sto", r.table]],
    link: ["Rezerviši drugi sto", `${getSeoSiteUrl()}/rezervacije`],
  });
}
