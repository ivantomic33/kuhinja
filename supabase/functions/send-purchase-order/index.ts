// Supabase Edge Function: send-purchase-order
// Marks draft → poslato then attempts email. No provider → 501.
// Auth: user JWT (chef+). Never emails real suppliers from automated tests.
// Recipients are decided here, never by the client: `to` is always the order's
// supplier contact_email, `cc` / `reply_to` may only be the caller's own email.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { withCors } from "../_shared/cors.ts";
import { z } from "https://esm.sh/zod@4.6.7";

const emailField = z
  .string()
  .trim()
  .email()
  .max(320)
  .transform((v) => v.toLowerCase());

const bodySchema = z
  .object({
    order_id: z.string().uuid(),
    // Optional confirmation only; must match the supplier on file.
    to: emailField.optional(),
    cc: emailField.optional(),
    reply_to: emailField.optional(),
  })
  .strict();

/** Sent purchase-order emails per workspace in a rolling 24 h window. */
const DAILY_SEND_LIMIT = 50;

const CORS_ALLOW_HEADERS = "authorization, x-client-info, apikey, content-type";

function json(body: object, status = 200) {
  return Response.json(body, { status });
}

function emailConfigured(getEnv: (k: string) => string | undefined): boolean {
  return Boolean(
    getEnv("RESEND_API_KEY") ||
      getEnv("SMTP_URL") ||
      getEnv("EMAIL_PROVIDER_URL"),
  );
}

Deno.serve(withCors(CORS_ALLOW_HEADERS, async (req) => {
  if (req.method !== "POST") {
    return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    if (!emailConfigured((k) => Deno.env.get(k))) {
      return json(
        {
          error: "email_provider_missing",
          message: "Email provider is not configured.",
        },
        501,
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) {
      return json({ error: "MISCONFIGURED" }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "UNAUTHORIZED" }, 401);

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return json({ error: "UNAUTHORIZED" }, 401);

    const raw = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) return json({ error: "INVALID_BODY" }, 400);

    const { order_id, to, cc, reply_to } = parsed.data;

    const { data: order, error: orderError } = await supabase
      .from("purchase_orders")
      .select("id, workspace_id, status, supplier_id, number")
      .eq("id", order_id)
      .maybeSingle();

    if (orderError || !order) return json({ error: "NOT_FOUND" }, 404);

    const { data: isChef } = await supabase.rpc("is_member", {
      p_workspace_id: order.workspace_id,
      p_min_role: "chef",
    });
    if (!isChef) return json({ error: "FORBIDDEN" }, 403);
    const { data: stockAlerts, error: featureError } = await supabase.rpc("workspace_has_feature", {
      p_workspace_id: order.workspace_id, p_feature: "stockAlerts",
    });
    if (featureError || stockAlerts !== true) return json({ error: "UPGRADE_REQUIRED" }, 402);

    if (!order.supplier_id) {
      return json({ error: "NO_SUPPLIER_EMAIL" }, 400);
    }

    const { data: supplier } = await supabase
      .from("suppliers")
      .select("contact_email, name")
      .eq("id", order.supplier_id)
      .eq("workspace_id", order.workspace_id)
      .maybeSingle();

    const supplierEmail = supplier?.contact_email?.trim().toLowerCase();
    if (!supplierEmail) {
      return json({ error: "NO_SUPPLIER_EMAIL" }, 400);
    }
    if (to && to !== supplierEmail) {
      return json({ error: "RECIPIENT_MISMATCH" }, 400);
    }

    const ownEmail = user.email?.trim().toLowerCase() ?? null;
    if ((cc && cc !== ownEmail) || (reply_to && reply_to !== ownEmail)) {
      return json({ error: "RECIPIENT_NOT_ALLOWED" }, 400);
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: sentToday, error: countError } = await supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", order.workspace_id)
      .gte("sent_at", since);
    if (countError) return json({ error: "INTERNAL" }, 500);
    if ((sentToday ?? 0) >= DAILY_SEND_LIMIT) {
      return json({ error: "RATE_LIMITED" }, 429);
    }

    // Atomic draft → poslato before send (idempotent).
    const { data: marked, error: markError } = await supabase.rpc(
      "mark_purchase_order_sent",
      { p_order_id: order_id, p_sent_to: supplierEmail },
    );

    if (markError) {
      const msg = markError.message ?? "";
      if (msg.includes("ORDER_NOT_DRAFT")) {
        return json({ error: "ALREADY_SENT" }, 409);
      }
      console.error("send_purchase_order_mark_failed", { order_id, code: markError.code ?? null });
      return json({ error: "MARK_FAILED" }, 400);
    }

    // Provider path intentionally not implemented beyond config gate.
    // If a future provider fails, compensate:
    try {
      // Placeholder: real provider call would go here.
      // Without a concrete SDK in-repo, treat missing implementation as failure
      // only when keys exist but no sender module — still return 501-style.
      console.info(
        JSON.stringify({
          event: "send_purchase_order_stub",
          order_id,
          // Addresses are personal data: log only whether a copy was requested.
          has_cc: Boolean(cc),
          has_reply_to: Boolean(reply_to),
          marked_id: (marked as { id?: string } | null)?.id ?? null,
        }),
      );
      return json({
        ok: true,
        sent: false,
        reason: "provider_stub",
        message:
          "Provider keys present but no mail sender module is wired; status left poslato for ops review.",
      });
    } catch (sendErr) {
      await supabase.rpc("revert_purchase_order_sent", { p_order_id: order_id });
      console.error("send_purchase_order_failed", sendErr);
      return json({ error: "SEND_FAILED" }, 502);
    }
  } catch (error) {
    console.error("send_purchase_order_crash", error);
    return json({ error: "INTERNAL" }, 500);
  }
}));
