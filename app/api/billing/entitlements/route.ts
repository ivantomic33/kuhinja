import { getEntitlement } from "@/lib/billing/entitlements";
import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";
import { assertAppOrigin } from "@/lib/security/origin";
import { requireActionUser } from "@/lib/server/action";

export const runtime = "nodejs";

async function handle(request: Request) {
  if (request.method !== "GET" && !assertAppOrigin(request)) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const auth = await requireActionUser();
  if ("error" in auth) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  try {
    // Pull active/trialing Paddle subscriptions into `subscriptions` when the
    // webhook lagged or checkout authorization went stale.
    await syncPaddleSubscriptionForUser(auth.user.id).catch((error) => {
      console.error("Entitlements Paddle sync failed", error);
    });

    const entitlement = await getEntitlement(auth.supabase, auth.user.id);
    return Response.json({
      plan: entitlement.plan,
      status: entitlement.status,
      isPremium: entitlement.isPremium,
      grace: entitlement.grace,
      trial_ends_at: entitlement.trial_ends_at,
      current_period_end: entitlement.current_period_end,
      paddle_customer_id: entitlement.paddle_customer_id,
      features: entitlement.features,
      limits: entitlement.limits,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "ENTITLEMENTS_UNAVAILABLE" }, { status: 503 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
