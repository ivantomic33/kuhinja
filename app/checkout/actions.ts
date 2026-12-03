"use server";

import { redirect } from "next/navigation";
import { gateBlocks, getRequestGate } from "@/lib/admin/gate";
import { checkoutHref, checkoutIntent } from "@/lib/billing/checkout-intent";
import { createCheckoutTransaction } from "@/lib/paddle/checkout";
import { requireCheckoutUser } from "./session";

export async function createCheckoutSession(formData: FormData) {
  const input = checkoutIntent.safeParse({
    plan_key: formData.get("plan_key"),
    interval: formData.get("interval"),
  });
  if (!input.success) redirect("/#cenovnik");

  const href = checkoutHref(input.data.plan_key, input.data.interval);
  const supabase = await requireCheckoutUser(href);
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${encodeURIComponent(href)}`);

  // Middleware gates only GET; this POST must apply suspension/maintenance itself, like requireActionUser().
  const blocked = gateBlocks(await getRequestGate(supabase));
  if (blocked === "unavailable") redirect(`${href}&error=CHECKOUT_UNAVAILABLE`);
  if (blocked) redirect("/odrzavanje");

  const result = await createCheckoutTransaction({ user, supabase }, input.data);
  if ("error" in result) {
    if (result.status === 401) redirect(`/login?next=${encodeURIComponent(href)}`);
    if (result.error === "CONSENT_REQUIRED") redirect(`/auth/legal-consent?next=${encodeURIComponent(href)}`);
    redirect(`${href}&error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/checkout?_ptxn=${encodeURIComponent(result.transactionId)}`);
}
