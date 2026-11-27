import { createHmac, randomUUID } from "node:crypto";
import { checked, expect, localDatabase, signIn, test } from "./fixtures";

test("syncs a signed Stripe update once and displays subscription status", async ({ account, page }) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("Stripe test secret must be configured.");
  const suffix = randomUUID().replaceAll("-", "");
  const customer = `cus_${suffix}`;
  const event = `evt_${suffix}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    id: event,
    type: "customer.subscription.created",
    created: timestamp,
    data: {
      object: {
        id: `sub_${suffix}`,
        object: "subscription",
        customer,
        status: "active",
        metadata: { treuplate_user_id: account.id },
      },
    },
  });
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const send = (raw: string) => page.request.post("/api/stripe/webhook", {
    data: raw,
    headers: { "Content-Type": "application/json", "Stripe-Signature": `t=${timestamp},v1=${signature}` },
  });

  expect((await send(body + " ")).status()).toBe(400);
  expect(await (await send(body)).json()).toMatchObject({ outcome: "processed" });
  expect(await (await send(body)).json()).toMatchObject({ outcome: "duplicate" });

  const { admin } = localDatabase();
  const rows = checked(await admin.from("subscriptions").select("id").eq("stripe_customer_id", customer));
  expect(rows).toHaveLength(1);
  await signIn(page, account, "/settings/billing");
  await expect(page.getByRole("heading", { name: "Stripe pretplate" })).toBeVisible();
  await expect(page.getByText("Aktivna", { exact: true })).toBeVisible();
});
