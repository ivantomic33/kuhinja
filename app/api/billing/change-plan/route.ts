import { z } from "zod";
import { requireManageableSubscription } from "@/lib/billing/guard";
import { priceIdFor } from "@/lib/billing/plans";
import { changePaddlePlan, retrieveManageablePaddleSubscription, paddleClient, withPlanMutation, BillingConflict } from "@/lib/billing/paddle-server";
import { checkoutIntent } from "@/lib/billing/checkout-intent";
import { assertAppOrigin } from "@/lib/security/origin";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { actionHttpStatus, readJsonBody, requireApiUser, withApiErrors } from "@/lib/server/api";

const changePlanSchema = z.object({
  planKey: checkoutIntent.shape.plan_key,
  interval: z.enum(["monthly", "yearly"]),
}).strict();

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 });
  }

  const auth = await requireApiUser();
  if ("error" in auth) return Response.json(auth, { status: actionHttpStatus(auth.error) });
  const body = await readJsonBody(request);
  if ("response" in body) return body.response;
  const parsed = changePlanSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: { code: "VALIDATION_ERROR" } }, { status: 400 });

  // Only the workspace owner (the payer) may change the plan — same as cancellation.
  const member = await requireWorkspaceMember("owner", undefined, auth);
  if ("error" in member) {
    const status = actionHttpStatus(member.error);
    return Response.json({ error: { code: status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" } }, { status });
  }

  const access = await requireManageableSubscription(auth);
  if ("error" in access) return Response.json({ error: access.error }, { status: access.error.status });

  const priceId = priceIdFor(parsed.data.planKey, parsed.data.interval);
  if (!priceId) return Response.json({ error: { code: "PRICE_UNAVAILABLE" } }, { status: 503 });
  try {
    return await withPlanMutation(access.userId, async () => {
      const paddle = paddleClient();
      const subscription = await retrieveManageablePaddleSubscription(paddle,
        access.subscription.paddle_subscription_id, access.subscription.paddle_customer_id);
      const outcome = subscription && await changePaddlePlan(paddle, subscription,
        parsed.data.planKey, parsed.data.interval, priceId);
      if (!outcome) return Response.json({ error: { code: "SUBSCRIPTION_CONFLICT" } }, { status: 409 });
      return Response.json(outcome);
    });
  } catch (error) {
    if (error instanceof BillingConflict) return Response.json({ error: { code: "BILLING_BUSY" } }, { status: 409 });
    console.error("Paddle change-plan failed");
    return Response.json({ error: { code: "BILLING_FAILED" } }, { status: 502 });
  }
}

export const POST = withApiErrors(handlePOST);
