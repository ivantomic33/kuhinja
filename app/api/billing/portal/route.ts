import { getEntitlement } from "@/lib/billing/entitlements";
import { paddleSdk } from "@/lib/paddle/sdk";
import { assertAppOrigin } from "@/lib/security/origin";
import { requireActionUser } from "@/lib/server/action";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!assertAppOrigin(request)) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const auth = await requireActionUser();
  if ("error" in auth) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  try {
    const entitlement = await getEntitlement(auth.supabase, auth.user.id);
    let paddleCustomerId = entitlement.paddleCustomerId;

    // Entitlements prefer the subscriptions row. Before the first webhook/sync
    // lands, fall back to the customer id stored on the profile at checkout.
    if (!paddleCustomerId) {
      const { data: profile } = await auth.supabase
        .from("profiles")
        .select("paddle_customer_id")
        .eq("id", auth.user.id)
        .maybeSingle();
      paddleCustomerId = profile?.paddle_customer_id ?? null;
    }

    if (!paddleCustomerId) return Response.json({ error: "CUSTOMER_NOT_FOUND" }, { status: 404 });

    const session = await paddleSdk().customerPortalSessions.create(paddleCustomerId);
    return Response.json({ url: session.urls.general.overview }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Paddle portal session failed");
    return Response.json({ error: "PORTAL_FAILED" }, { status: 502 });
  }
}
