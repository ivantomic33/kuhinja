import { NextResponse, type NextRequest } from "next/server";
import { alertChannels, emailContent, sameSecret, telegramText, type PendingAlert } from "@/lib/admin/alert-format";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSeoSiteUrl } from "@/lib/seo/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

async function sendTelegram(text: string): Promise<void> {
  const token = process.env.ADMIN_ALERT_TELEGRAM_BOT_TOKEN!.trim();
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: process.env.ADMIN_ALERT_TELEGRAM_CHAT_ID!.trim(),
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
}

async function sendEmail(alerts: PendingAlert[], origin: string): Promise<void> {
  const { subject, text, html } = emailContent(alerts, origin);
  const to = process.env.ADMIN_ALERT_EMAIL_TO!.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
    },
    body: JSON.stringify({ from: process.env.ADMIN_ALERT_EMAIL_FROM!.trim(), to, subject, text, html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

/**
 * Owner alerts. Call every 5–15 minutes from a scheduler with
 * `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this header itself).
 * Without a valid secret the route answers 404 so it is not discoverable.
 */
async function handle(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
  if (!(await sameSecret(token, process.env.CRON_SECRET?.trim()))) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const admin = createAdminClient();
  const rpc = admin.rpc.bind(admin) as unknown as LooseRpc;
  const scan = await rpc("admin_alerts_scan");
  if (scan.error) {
    console.error("[cron:admin-alerts] scan", scan.error.code, scan.error.message);
    return json({ ok: false }, 500);
  }
  const pending = (Array.isArray(scan.data) ? scan.data : []) as PendingAlert[];
  const channels = alertChannels(process.env);
  const used = (Object.keys(channels) as (keyof typeof channels)[]).filter((k) => channels[k]);
  if (pending.length === 0 || used.length === 0) {
    // Still record the run so the health page shows the scheduler is alive.
    await rpc("admin_alerts_finish", {
      p_sent: [],
      p_failed: [],
      p_channels: used,
      p_error: pending.length > 0 ? "Nijedan kanal nije podešen" : null,
    });
    return json({ ok: true, pending: pending.length, sent: 0, channels: used });
  }

  const origin = getSeoSiteUrl();
  const errors: string[] = [];
  let delivered = false;
  if (channels.telegram) {
    try {
      await sendTelegram(telegramText(pending, origin));
      delivered = true;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Telegram");
    }
  }
  if (channels.email) {
    try {
      await sendEmail(pending, origin);
      delivered = true;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Email");
    }
  }

  const ids = pending.map((a) => a.id);
  const finish = await rpc("admin_alerts_finish", {
    p_sent: delivered ? ids : [],
    p_failed: delivered ? [] : ids,
    p_channels: used,
    p_error: errors.length ? errors.join("; ").slice(0, 300) : null,
  });
  if (finish.error) console.error("[cron:admin-alerts] finish", finish.error.code, finish.error.message);
  return json({ ok: delivered, pending: pending.length, sent: delivered ? pending.length : 0, channels: used }, delivered ? 200 : 502);
}

export const GET = handle;
export const POST = handle;
