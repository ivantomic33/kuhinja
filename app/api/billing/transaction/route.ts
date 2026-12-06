import { z } from "zod";
import { checkoutIntent } from "@/lib/billing/checkout-intent";
import { createCheckoutTransaction } from "@/lib/paddle/checkout";
import { assertAppOrigin } from "@/lib/security/origin";
import { actionHttpStatus, readJsonBody, requireApiUser, withApiErrors } from "@/lib/server/api";

export const runtime = "nodejs";

const inputSchema = z.union([
  checkoutIntent.strict(),
  z.object({ priceTier: z.enum(["monthly", "yearly"]) }).strict()
    .transform(({ priceTier }) => ({ plan_key: "pro" as const, interval: priceTier })),
]);

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const auth = await requireApiUser();
  if ("error" in auth) return Response.json({ error: auth.error.code }, { status: actionHttpStatus(auth.error) });

  const body = await readJsonBody(request);
  if ("response" in body) return body.response;
  const input = inputSchema.safeParse(body.data);
  if (!input.success) return Response.json({ error: "VALIDATION_ERROR" }, { status: 400 });

  const result = await createCheckoutTransaction(auth, input.data);
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result);
}

export const POST = withApiErrors(handlePOST);
