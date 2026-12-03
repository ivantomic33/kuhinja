import "server-only";
import { campaignHtml } from "@/lib/email/campaign-html";
import { createUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { getSiteUrl } from "@/lib/seo/site";
import { createAdminClient } from "@/lib/supabase/admin";

/** Server secret for unsubscribe links; at least 32 chars so links cannot be forged. */
export function unsubscribeSecret() {
  const secret = process.env.MARKETING_UNSUBSCRIBE_SECRET?.trim();
  if (!secret || secret.length < 32) throw new Error("MARKETING_UNSUBSCRIBE_SECRET is missing or too short.");
  return secret;
}

export function unsubscribeUrl(userId: string) {
  const token = createUnsubscribeToken(userId, unsubscribeSecret());
  return `${getSiteUrl()}/api/email/unsubscribe?t=${encodeURIComponent(token)}`;
}

/** Users with an active marketing consent for the current version (withdrawn ones excluded). */
export async function listMarketingRecipients(): Promise<{ userId: string; email: string }[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("legal_consents")
    .select("user_id")
    .eq("document", "marketing")
    .eq("version", LEGAL_VERSIONS.marketing.version)
    .is("withdrawn_at", null);
  if (error) throw new Error(`Could not list marketing recipients: ${error.code}`);

  const recipients: { userId: string; email: string }[] = [];
  // shortcut: one auth lookup per recipient, fine for hundreds; page auth.admin.listUsers past a few thousand.
  for (const userId of new Set((data ?? []).map((row) => row.user_id))) {
    const { data: found } = await admin.auth.admin.getUserById(userId);
    const user = found?.user;
    const banned = user?.banned_until ? new Date(user.banned_until) > new Date() : false;
    if (user?.email && user.email_confirmed_at && !banned) recipients.push({ userId, email: user.email });
  }
  return recipients;
}

/** Marks the user's marketing consent withdrawn (unsubscribe link, no session). */
export async function withdrawMarketingConsent(userId: string) {
  const { error } = await createAdminClient()
    .from("legal_consents")
    .update({ withdrawn_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("document", "marketing")
    .is("withdrawn_at", null);
  if (error) throw new Error(`Could not withdraw marketing consent: ${error.code}`);
}

/** Count of active consents for the current version (send skips unconfirmed/banned, so may be lower). */
export async function countMarketingRecipients() {
  const { count, error } = await createAdminClient()
    .from("legal_consents")
    .select("user_id", { count: "exact", head: true })
    .eq("document", "marketing")
    .eq("version", LEGAL_VERSIONS.marketing.version)
    .is("withdrawn_at", null);
  if (error) throw new Error(`Could not count marketing recipients: ${error.code}`);
  return count ?? 0;
}

export type Campaign = { subject: string; text: string };

/** One marketing email via Resend with its own unsubscribe link and RFC 8058 one-click headers. */
export async function sendMarketingEmail(to: { userId: string; email: string }, { subject, text }: Campaign) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MARKETING_EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error("RESEND_API_KEY or MARKETING_EMAIL_FROM is missing.");
  const link = unsubscribeUrl(to.userId);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from,
      to: [to.email],
      subject,
      html: `${campaignHtml(text)}<hr><p style="font-size:12px;color:#888">Dobijaš ovaj mejl jer si uključio novosti i ponude. <a href="${link}">Odjavi se</a></p>`,
      text: `${text.trim()}\n\n---\nOdjava: ${link}`,
      headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) console.error("[marketing-email] Resend", res?.status ?? "network");
  return Boolean(res?.ok);
}

/** Sends the campaign to every consenting user, one email each (Gmail/Yahoo bulk rules). */
export async function sendMarketingCampaign(campaign: Campaign) {
  let sent = 0;
  let failed = 0;
  for (const recipient of await listMarketingRecipients()) {
    if (await sendMarketingEmail(recipient, campaign)) sent += 1;
    else failed += 1;
  }
  return { sent, failed };
}
