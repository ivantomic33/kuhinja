import type { ReactNode } from "react";
import { PaddleCheckout } from "@/components/billing/PaddleCheckout";
import { AppBanners } from "@/components/layout/AppBanners";
import { AppShell } from "@/components/layout/AppShell";
import { gateBlocks, getRequestGate } from "@/lib/admin/gate";
import { OfflineSync } from "@/components/pwa/OfflineSync";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { requireUser } from "@/lib/auth/require-user";
import type { PlanQueryResult } from "@/lib/hooks/usePlan";
import { loadShellContext } from "@/lib/layout/shell-data";
import { AppQueryProvider } from "@/lib/query/provider";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { hasRequiredConsents } from "@/lib/legal/consent";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getEntitlements } from "@/lib/plan/entitlements";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

/** Shared authenticated shell for app routes and standalone pages like /premium. */
export default async function ProtectedAppShell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  // Independent read-only lookups run together instead of one round trip each.
  // Admin panel gate: maintenance (non-admins) and suspension → maintenance
  // page; banners for the effective plan. One cheap definer RPC per render.
  const planDetailsPromise = getPlanDetails();
  const gatePromise = planDetailsPromise.then((details) => getRequestGate(supabase, details.plan));
  // cache()d: warms the workspace lookup loadShellContext awaits below.
  void resolveActiveWorkspace().catch(() => null);
  const consented = await hasRequiredConsents(supabase, user.id);
  // Every provider: a missing or outdated terms/privacy acceptance goes to the accept page first.
  if (!consented) {
    gatePromise.catch(() => null);
    redirect("/auth/legal-consent");
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) || null;

  const [planDetails, gate] = await Promise.all([planDetailsPromise, gatePromise]);
  // "unavailable" only blocks mutations (requireActionUser); /odrzavanje would bounce back.
  const blocked = gateBlocks(gate);
  if (blocked && blocked !== "unavailable") {
    redirect("/odrzavanje");
  }

  const shell = await loadShellContext(supabase, {
    userId: user.id,
    email: user.email ?? null,
    metadataName: displayName,
    plan: planDetails.plan,
    isAdmin: gate.isAdmin,
  });

  const initialPlan: PlanQueryResult = {
    ...planDetails,
    plan: shell.plan,
    entitlements: getEntitlements(shell.plan),
    accountName: displayName ?? user.email ?? null,
    email: user.email ?? null,
  };

  return (
    <AppQueryProvider>
      <OfflineSync />
      {process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT === "production" && (
        <PaddleCheckout customerId={planDetails.paddleCustomerId} />
      )}
      <MotionProvider>
        <AppShell
          shell={shell}
          supportUserId={user.id}
          initialPlan={initialPlan}
          banners={gate.banners.length ? <AppBanners banners={gate.banners} /> : null}
        >
          {children}
        </AppShell>
      </MotionProvider>
    </AppQueryProvider>
  );
}
