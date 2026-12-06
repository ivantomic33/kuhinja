import { z } from "zod";
import { requireManageableSubscription } from "@/lib/billing/guard";
import { retrieveManageablePaddleSubscription, setPaddleCancellation, paddleClient, withPlanMutation, BillingConflict } from "@/lib/billing/paddle-server";
import { assertAppOrigin } from "@/lib/security/origin";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { actionHttpStatus, readJsonBody, requireApiUser, withApiErrors } from "@/lib/server/api";

const cancellationSchema = z.object({ cancelAtPeriodEnd: z.boolean() }).strict();

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 });
  }

  const auth = await requireApiUser();
  if ("error" in auth) return Response.json(auth, { status: actionHttpStatus(auth.error) });
  const body = await readJsonBody(request);
  if ("response" in body) return body.response;
  const parsed = cancellationSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: { code: "VALIDATION_ERROR" } }, { status: 400 });

  // Only the workspace owner (the payer) may stop or resume renewal.
  const member = await requireWorkspaceMember("owner", undefined, auth);
  if ("error" in member) {
    const status = actionHttpStatus(member.error);
    return Response.json({ error: { code: status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" } }, { status });
  }

  const access = await requireManageableSubscription(auth);
  if ("error" in access) return Response.json({ error: access.error }, { status: access.error.status });

  try {
    return await withPlanMutation(access.userId, async () => {
      const paddle = paddleClient();
      const subscription = await retrieveManageablePaddleSubscription(paddle,
        access.subscription.paddle_subscription_id, access.subscription.paddle_customer_id);
      const outcome = subscription && await setPaddleCancellation(paddle, subscription, parsed.data.cancelAtPeriodEnd);
      if (!outcome) return Response.json({ error: { code: "SUBSCRIPTION_CONFLICT" } }, { status: 409 });
      return Response.json(outcome);
    });
  } catch (error) {
    if (error instanceof BillingConflict) return Response.json({ error: { code: "BILLING_BUSY" } }, { status: 409 });
    console.error("Paddle cancellation failed");
    return Response.json({ error: { code: "BILLING_FAILED" } }, { status: 502 });
  }
}

export const POST = withApiErrors(handlePOST);
