import { z } from "zod";
import { paddleClient } from "@/lib/billing/paddle-server";
import * as sr from "@/lib/i18n/sr";
import { assertAppOrigin } from "@/lib/security/origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAnonClient } from "@/lib/supabase/server";
import { BillingBusyError, withBillingLock } from "@/supabase/functions/_shared/billing-lock";
import { cancelCustomerBilling } from "@/supabase/functions/_shared/paddle-checkout";
import { readJsonBody, withApiErrors } from "@/lib/server/api";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { decodeJwtPayload, mfaPending } from "@/lib/auth/session-policy";

export const runtime = "nodejs";

const confirmation = z.object({ confirmation: z.literal(sr.settings.deleteConfirmWord) }).strict();
const sessionClaims = z.object({ session_id: z.string().uuid() });

function verifiedTokenSessionId(token: string) {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims = sessionClaims.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return claims.success ? claims.data.session_id : null;
  } catch {
    return null;
  }
}

function failure(error: string, status: number) {
  return Response.json({ error }, { status });
}

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return failure("FORBIDDEN", 403);
  }
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return failure("UNAUTHORIZED", 401);
  const body = await readJsonBody(request, 1024);
  if ("response" in body) return body.response;
  if (!confirmation.safeParse(body.data).success) {
    return failure("INVALID_CONFIRMATION", 400);
  }

  try {
    const { data: { user }, error } = await createAnonClient().auth.getUser(token);
    if (error || !user) return failure("UNAUTHORIZED", 401);
    if (mfaPending(decodeJwtPayload(token)?.aal, user.factors)) return failure("MFA_REQUIRED", 403);
    if (!(await hitRateLimit({ bucket: "delete:user", limit: 5, windowSeconds: 900, failClosed: true }, user.id))) {
      return failure("RATE_LIMITED", 429);
    }
    const sessionId = verifiedTokenSessionId(token);
    if (!sessionId) return failure("RECENT_SIGN_IN_REQUIRED", 403);

    const admin = createAdminClient();
    return await withBillingLock(admin, `customer:${user.id}`, async (lockToken) => {
      const params = { p_user_id: user.id, p_session_id: sessionId, p_token: lockToken };
      const authorization = await admin.rpc("authorize_billing_account_deletion", params);
      if (authorization.error) {
        console.error("Account deletion authorization failed", authorization.error.code);
        return failure("DELETE_FAILED", 500);
      }
      if (authorization.data !== true) return failure("RECENT_SIGN_IN_REQUIRED", 403);

      const profile = await admin.from("profiles").select("paddle_customer_id").eq("id", user.id).maybeSingle();
      if (profile.error) {
        console.error("Account deletion profile lookup failed", profile.error.code);
        return failure("DELETE_FAILED", 500);
      }
      if (profile.data?.paddle_customer_id) {
        try {
          await cancelCustomerBilling(paddleClient(), profile.data.paddle_customer_id);
        } catch {
          console.error("Account deletion Paddle cancellation failed");
          return failure("BILLING_CANCEL_FAILED", 502);
        }
      }

      const deleted = await admin.rpc("delete_billing_account", params);
      if (deleted.error) {
        console.error("Account deletion transaction failed", deleted.error.code);
        return failure("DELETE_FAILED", 500);
      }
      if (deleted.data !== true) return failure("RECENT_SIGN_IN_REQUIRED", 403);
      return Response.json({ success: true });
    });
  } catch (error) {
    if (error instanceof BillingBusyError) return failure("BILLING_BUSY", 409);
    console.error("Account deletion request failed");
    return failure("DELETE_FAILED", 500);
  }
}

export const POST = withApiErrors(handlePOST);
