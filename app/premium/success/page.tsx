import { redirect } from "next/navigation";
import { getEntitlement } from "@/lib/billing/entitlements";
import { planDisplayName } from "@/lib/plan/entitlements";
import * as sr from "@/lib/i18n/sr";
import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { PaymentConfirmation, type ConfirmedSubscription } from "./payment-confirmation";

export const metadata = { title: sr.billing.confirmation.pendingTitle, robots: { index: false, follow: false } };

export default async function PaymentSuccessPage() {
  const user = await getServerUser();
  if (!user) redirect("/login?next=%2Fpremium%2Fsuccess");
  const userId = user.id;

  const supabase = await createClient();
  let confirmed: ConfirmedSubscription | null = null;
  async function readConfirmation(): Promise<ConfirmedSubscription | null> {
    const { plan, status } = await getEntitlement(supabase, userId);
    if (plan === "free" || (status !== "active" && status !== "trialing")) return null;
    return { planName: planDisplayName(plan), trialing: status === "trialing" };
  }

  try {
    confirmed = await readConfirmation();

    // Webhook may still be in flight, or checkout authorization may be stale.
    // Reconcile active/trialing Paddle subscriptions onto the local row.
    if (!confirmed) {
      await syncPaddleSubscriptionForUser(userId).catch(() => false);
      confirmed = await readConfirmation();
    }
  } catch {
    // A temporary database error is retried by the same polling flow.
  }
  return <PaymentConfirmation confirmed={confirmed} />;
}
