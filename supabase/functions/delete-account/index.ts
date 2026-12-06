// Supabase Edge Function: delete-account
// Verifies the caller before invoking the service-role-only deletion transaction.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { withCors } from "../_shared/cors.ts";
import { paddleApi } from "../_shared/paddle.ts";
import { cancelCustomerBilling } from "../_shared/paddle-checkout.ts";
import { z } from "https://esm.sh/zod@4.6.7";
import { allowDeletionAttempt, readDeletionBody } from "../_shared/deletion-guards.ts";
import {
  BillingBusyError,
  withBillingLock,
} from "../_shared/billing-lock.ts";

const confirmationSchema = z.object({ confirmation: z.literal("OBRIŠI") }).strict();
const sessionSchema = z.object({ session_id: z.string().uuid(), aal: z.string().optional() });

const CORS_ALLOW_HEADERS = "authorization, x-client-info, apikey, content-type";

function json(body: object, status = 200) {
  return Response.json(body, { status });
}

/** Decode JWT payload (base64url) and read session_id without trusting unverified claims alone. */
function readSessionClaims(token: string): z.infer<typeof sessionSchema> | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const parsed = sessionSchema.safeParse(JSON.parse(atob(b64 + pad)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

Deno.serve(withCors(CORS_ALLOW_HEADERS, async (req) => {

  if (req.method !== "POST") {
    return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("delete-account missing env");
      return json({ error: "DELETE_FAILED" }, 500);
    }

    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) {
      return json({ error: "UNAUTHORIZED" }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser(token);

    if (userError || !user) {
      return json({ error: "UNAUTHORIZED" }, 401);
    }

    // session_id only from the token already verified by Auth above.
    const claims = readSessionClaims(token);
    if (!claims) {
      return json({ error: "RECENT_SIGN_IN_REQUIRED" }, 403);
    }
    if (claims.aal !== "aal2" && user.factors?.some((factor) => factor.status === "verified")) {
      return json({ error: "MFA_REQUIRED" }, 403);
    }
    const sessionId = claims.session_id;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (!await allowDeletionAttempt(admin, user.id, Deno.env.get("RATE_LIMIT_HMAC_KEY"))) {
      return new Response(JSON.stringify({ error: "RATE_LIMITED" }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "900" },
      });
    }
    const input = await readDeletionBody(req);
    if ("error" in input) {
      return json({ error: input.error }, input.error === "PAYLOAD_TOO_LARGE" ? 413 : 400);
    }
    if (!confirmationSchema.safeParse(input.body).success) {
      return json({ error: "INVALID_CONFIRMATION" }, 400);
    }
    return await withBillingLock(
      admin,
      `customer:${user.id}`,
      async (lockToken) => {
        const params = {
          p_user_id: user.id,
          p_session_id: sessionId,
          p_token: lockToken,
        };
        const preflight = await admin.rpc(
          "authorize_billing_account_deletion",
          params,
        );
        if (preflight.error) {
          console.error("authorize_billing_account_deletion", preflight.error.code);
          return json({ error: "DELETE_FAILED" }, 500);
        }
        if (preflight.data !== true) {
          return json({ error: "RECENT_SIGN_IN_REQUIRED" }, 403);
        }

        const profile = await admin
          .from("profiles")
          .select("paddle_customer_id")
          .eq("id", user.id)
          .maybeSingle();
        if (profile.error) {
          console.error("delete-account profile", profile.error.code);
          return json({ error: "DELETE_FAILED" }, 500);
        }

        const customerId = profile.data?.paddle_customer_id;
        if (customerId) {
          try {
            await cancelCustomerBilling(paddleApi((key) => Deno.env.get(key)), customerId);
          } catch (paddleError) {
            console.error(
              "delete-account paddle cancel failed",
              paddleError instanceof Error ? paddleError.message : "unknown",
            );
            return json({ error: "DELETE_FAILED" }, 500);
          }
        }

        const { data: deleted, error } = await admin.rpc(
          "delete_billing_account",
          params,
        );

        if (error) {
          console.error("Account deletion failed", error.code);
          return json({ error: "DELETE_FAILED" }, 500);
        }
        if (deleted !== true) {
          return json({ error: "RECENT_SIGN_IN_REQUIRED" }, 403);
        }
        return json({ success: true });
      },
    );
  } catch (error) {
    if (error instanceof BillingBusyError) {
      return json({ error: "BILLING_BUSY" }, 409);
    }
    console.error(
      "delete-account unhandled",
      error instanceof Error ? error.message : "unknown",
    );
    return json({ error: "DELETE_FAILED" }, 500);
  }
}));
