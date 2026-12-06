import { getEntitlement } from "@/lib/billing/entitlements";
import { syncPaddleSubscriptionForUser } from "@/lib/billing/sync-subscription";
import { assertAppOrigin } from "@/lib/security/origin";
import { actionHttpStatus, requireApiUser, withApiErrors } from "@/lib/server/api";

export const runtime = "nodejs";

async function handle(sync: boolean) {
  const auth = await requireApiUser();
  if ("error" in auth) return Response.json({ error: auth.error.code }, { status: actionHttpStatus(auth.error) });

  try {
    // Pull active/trialing Paddle subscriptions into `subscriptions` when the
    // webhook lagged or checkout authorization went stale. POST only: GET stays side-effect free.
    if (sync) {
      await syncPaddleSubscriptionForUser(auth.user.id).catch((error) => {
        console.error("Entitlements Paddle sync failed", error);
      });
    }

    const entitlement = await getEntitlement(auth.supabase, auth.user.id);
    return Response.json({
      plan: entitlement.plan,
      status: entitlement.status,
      isPremium: entitlement.isPremium,
      grace: entitlement.grace,
      trial_ends_at: entitlement.trial_ends_at,
      current_period_end: entitlement.current_period_end,
      features: entitlement.features,
      limits: entitlement.limits,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "ENTITLEMENTS_UNAVAILABLE" }, { status: 503 });
  }
}

async function handleGET() {
  return handle(false);
}

async function handlePOST(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  return handle(true);
}

export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
