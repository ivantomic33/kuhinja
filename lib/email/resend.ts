import "server-only";

export type ResendEmail = {
  from?: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  /** Extra email headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
};

/** Default sender for every app email; feature-specific *_EMAIL_FROM vars override it. */
export function defaultEmailFrom(): string | undefined {
  return process.env.EMAIL_FROM?.trim() || undefined;
}

export function resendConfigured(from = defaultEmailFrom()): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && from);
}

/** Sends one email through Resend. Never throws; returns false when not configured or the send failed. */
export async function sendResendEmail(tag: string, m: ResendEmail): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = m.from || defaultEmailFrom();
  if (!apiKey || !from) {
    console.warn(`[${tag}] RESEND_API_KEY or EMAIL_FROM missing, email skipped`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // Resend rejects requests without a User-Agent (403, code 1010).
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "User-Agent": "treuplate/1.0" },
      body: JSON.stringify({
        from,
        to: m.to,
        subject: m.subject,
        text: m.text,
        html: m.html,
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        ...(m.headers ? { headers: m.headers } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(`[${tag}]`, res.status);
    return res.ok;
  } catch (error) {
    console.error(`[${tag}]`, error instanceof Error ? error.message : error);
    return false;
  }
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
