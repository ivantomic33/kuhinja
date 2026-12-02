/** Pure helpers for owner alerts (no I/O, safe to unit test). */

export type PendingAlert = { id: number; kind: string; title: string; body: string; link: string | null };

export const ALERT_KIND_LABEL: Record<string, string> = {
  payment_failed: "Neuspelo plaćanje",
  ticket_stale: "Tiket čeka",
  signup_spike: "Skok registracija",
  dangerous_action: "Opasna akcija",
  admin_new_ip: "Nova IP adresa",
};

export type AlertChannels = { telegram: boolean; email: boolean };

/** Which channels are configured (only presence of env values, never the values). */
export function alertChannels(env: Record<string, string | undefined>): AlertChannels {
  const has = (k: string) => Boolean(env[k]?.trim());
  return {
    telegram: has("ADMIN_ALERT_TELEGRAM_BOT_TOKEN") && has("ADMIN_ALERT_TELEGRAM_CHAT_ID"),
    email: has("RESEND_API_KEY") && has("ADMIN_ALERT_EMAIL_TO") && has("ADMIN_ALERT_EMAIL_FROM"),
  };
}

/** Absolute link only for relative /admin paths; anything else is dropped. */
export function alertUrl(origin: string | null | undefined, link: string | null | undefined): string | null {
  if (!origin || !link || !/^\/admin(\/|\?|$)/.test(link)) return null;
  try {
    const base = new URL(origin);
    if (base.protocol !== "https:" && base.hostname !== "localhost") return null;
    return new URL(link, base.origin).toString();
  } catch {
    return null;
  }
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One Telegram message (HTML parse mode) for a batch of alerts, max 4096 chars. */
export function telegramText(alerts: PendingAlert[], origin: string | null): string {
  const parts = alerts.map((a) => {
    const url = alertUrl(origin, a.link);
    const head = `<b>${escapeHtml(a.title)}</b>`;
    const body = escapeHtml(a.body);
    return url ? `${head}\n${body}\n<a href="${escapeHtml(url)}">Otvori u admin panelu</a>` : `${head}\n${body}`;
  });
  let text = `🔔 Treuplate admin · ${alerts.length === 1 ? "1 upozorenje" : `${alerts.length} upozorenja`}\n\n`;
  for (const p of parts) {
    if (text.length + p.length + 2 > 4000) {
      text += "…";
      break;
    }
    text += `${p}\n\n`;
  }
  return text.trimEnd();
}

/** Plain-text + HTML email for a batch. */
export function emailContent(alerts: PendingAlert[], origin: string | null): { subject: string; text: string; html: string } {
  const subject =
    alerts.length === 1 ? `[Treuplate admin] ${alerts[0].title}` : `[Treuplate admin] ${alerts.length} upozorenja`;
  const text = alerts
    .map((a) => {
      const url = alertUrl(origin, a.link);
      return `${a.title}\n${a.body}${url ? `\n${url}` : ""}`;
    })
    .join("\n\n");
  const html = alerts
    .map((a) => {
      const url = alertUrl(origin, a.link);
      return `<p><strong>${escapeHtml(a.title)}</strong><br>${escapeHtml(a.body)}${
        url ? `<br><a href="${escapeHtml(url)}">Otvori u admin panelu</a>` : ""
      }</p>`;
    })
    .join("");
  return { subject, text, html };
}

/** Constant-time comparison of a bearer token (both sides are hashed first). */
export async function sameSecret(given: string | null | undefined, expected: string | null | undefined): Promise<boolean> {
  if (!given || !expected || expected.length < 16) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
