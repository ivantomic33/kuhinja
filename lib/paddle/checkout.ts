import "server-only";
import type { z } from "zod";
import { checkoutIntent } from "@/lib/billing/checkout-intent";
import { hasPremium } from "@/lib/billing/entitlements-server";
import { BillingConflict, paddleClient, withPlanMutation } from "@/lib/billing/paddle-server";
import { isEntitledPaddleStatus } from "@/lib/billing/paddle-status";
import { trialPriceIdFor, priceIdFor } from "@/lib/billing/plans";
import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";
import { hasRequiredConsents } from "@/lib/legal/consent";
import type { ActionUserContext } from "@/lib/server/action";
import { createAdminClient } from "@/lib/supabase/admin";
import { matchesPaddleInterval, matchingTrialPrice, type PaddlePrice, type PaddleTransaction } from "@/supabase/functions/_shared/paddle";
import { cancelPendingTransaction, customerSubscriptions, pendingSignupTransactions } from "@/supabase/functions/_shared/paddle-checkout";

type PaddleCustomer = { id: string; status: string; custom_data: ({ supabase_user_id?: string } & Record<string, unknown>) | null };
type CheckoutResult = { transactionId: string } | { status: number; error: string };
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export async function createCheckoutTransaction(
  auth: ActionUserContext,
  { plan_key: plan, interval }: z.infer<typeof checkoutIntent>,
): Promise<CheckoutResult> {
  const { user, supabase } = auth;
  if (!user.email || !user.email_confirmed_at) return { status: 401, error: "UNAUTHORIZED" };
  const email = user.email;
  try {
    if (!(await hasRequiredConsents(supabase, user.id))) {
      return { status: 403, error: "CONSENT_REQUIRED" };
    }
    return await withPlanMutation(user.id, async (): Promise<CheckoutResult> => {
      if (await hasPremium(user.id, supabase)) {
        return { status: 409, error: "EXISTING_SUBSCRIPTION" };
      }

      const admin = createAdminClient();
      const profile = await admin.from("profiles").select("paddle_customer_id, full_name").eq("id", user.id).single();
      if (profile.error || !profile.data) {
        console.error("Checkout profile lookup failed:", profile.error?.code, profile.error?.message);
        return { status: 503, error: "PROFILE_UNAVAILABLE" };
      }
      const api = paddleClient();
      let customerId = profile.data.paddle_customer_id;
      if (!customerId) {
        let customer: PaddleCustomer | undefined;
        // Paddle lists only active customers by default, but an archived one still owns the email.
        for await (const match of api.list<PaddleCustomer>(`/customers?email=${encodeURIComponent(email)}&status=active,archived`)) {
          if (customer) return { status: 409, error: "CUSTOMER_CONFLICT" };
          const formerUser = match.custom_data?.supabase_user_id;
          if (formerUser === user.id) {
            customer = match;
            continue;
          }
          // Claim only an orphan: no profile links it and its former account is gone, whether deleted
          // in-app or straight from the Supabase dashboard (no paddle_released_customers row then).
          // The caller has a confirmed email, and Paddle emails are unique, so the orphan is theirs.
          const linked = await admin.from("profiles").select("id").eq("paddle_customer_id", match.id).limit(1);
          if (linked.error) return { status: 503, error: "PROFILE_UNAVAILABLE" };
          if (linked.data.length) return { status: 409, error: "CUSTOMER_CONFLICT" };
          if (formerUser && UUID.test(formerUser)) {
            const former = await admin.from("profiles").select("id").eq("id", formerUser).maybeSingle();
            if (former.error) return { status: 503, error: "PROFILE_UNAVAILABLE" };
            if (former.data) return { status: 409, error: "CUSTOMER_CONFLICT" };
          }
          customer = await api.patch<PaddleCustomer>(`/customers/${match.id}`, {
            custom_data: { ...match.custom_data, supabase_user_id: user.id },
          });
        }
        if (customer?.status === "archived") {
          customer = await api.patch<PaddleCustomer>(`/customers/${customer.id}`, { status: "active" });
        }
        customer ??= await api.post<PaddleCustomer>("/customers", {
          email,
          ...(profile.data.full_name && { name: profile.data.full_name }),
          custom_data: { supabase_user_id: user.id },
        });
        customerId = customer.id;
        const saved = await admin.from("profiles").update({ paddle_customer_id: customerId })
          .eq("id", user.id).select("id").single();
        if (saved.error || !saved.data) return { status: 503, error: "CUSTOMER_SAVE_FAILED" };
      }

      let returning = false;
      for await (const subscription of customerSubscriptions(api, customerId)) {
        returning = true;
        if (isEntitledPaddleStatus(subscription.status)) {
          // Local row may be missing when the webhook lost a stale authorization.
          await syncPaddleSubscriptionForUser(user.id).catch(() => false);
          return { status: 409, error: "EXISTING_SUBSCRIPTION" };
        }
        if (subscription.status !== "canceled") return { status: 409, error: "EXISTING_SUBSCRIPTION" };
      }

      const regularId = priceIdFor(plan, interval);
      if (!regularId) return { status: 503, error: "PRICE_UNAVAILABLE" };
      const regular = await api.get<PaddlePrice>(`/prices/${regularId}`);
      if (!matchesPaddleInterval(regular, interval)) {
        return { status: 503, error: "PRICE_UNAVAILABLE" };
      }

      let priceId = regularId;
      const trialId = !returning && plan === "pro" && trialPriceIdFor(plan, interval);
      if (trialId && trialId !== regularId) {
        try {
          const trial = await api.get<PaddlePrice>(`/prices/${trialId}`);
          if (matchesPaddleInterval(trial, interval) && matchingTrialPrice(trial, regular)) priceId = trialId;
        } catch (error) {
          console.error("Paddle trial price skipped", error);
        }
      }

      let reusable: PaddleTransaction | undefined;
      for await (const transaction of pendingSignupTransactions(api, customerId)) {
        if (transaction.status === "paid") return { status: 409, error: "CHECKOUT_PROCESSING" };
        if (!reusable && transaction.items.length === 1 && transaction.items[0].price.id === priceId) {
          reusable = transaction;
        } else {
          await cancelPendingTransaction(api, transaction);
        }
      }

      const transactionId = reusable?.id ?? (await api.post<PaddleTransaction>("/transactions", {
        items: [{ price_id: priceId, quantity: 1 }],
        customer_id: customerId,
        collection_mode: "automatic",
        custom_data: { treuplate_checkout: true, user_id: user.id },
      })).id;
      if (!/^txn_[a-z\d]{26}$/.test(transactionId)) return { status: 503, error: "CHECKOUT_UNAVAILABLE" };

      const authorization = await admin.from("paddle_checkout_authorizations").upsert({
        transaction_id: transactionId, user_id: user.id, customer_id: customerId, price_id: priceId,
      }, { onConflict: "transaction_id", ignoreDuplicates: true });
      if (authorization.error) return { status: 503, error: "CHECKOUT_UNAVAILABLE" };
      return { transactionId };
    });
  } catch (error) {
    if (error instanceof BillingConflict) return { status: 409, error: "BILLING_BUSY" };
    console.error("Paddle checkout failed:", error);
    const message = error instanceof Error ? error.message : "";
    if (
      message.includes("Billing lock unavailable") ||
      message.includes("Invalid Paddle configuration") ||
      message.includes("Missing Paddle API key") ||
      message.includes("Paddle environment")
    ) {
      return { status: 503, error: "CHECKOUT_UNAVAILABLE" };
    }
    if (/\bPaddle (GET|POST|PATCH) 404\b/.test(message)) {
      return { status: 503, error: "PRICE_UNAVAILABLE" };
    }
    return { status: 502, error: "CHECKOUT_FAILED" };
  }
}
