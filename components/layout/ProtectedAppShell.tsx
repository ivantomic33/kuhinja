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

/** Shared authenticated shell for app routes and standalone pages like /premium. */
export default async function ProtectedAppShell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  // Every provider: a missing or outdated terms/privacy acceptance goes to the accept page first.
  if (!(await hasRequiredConsents(await createClient(), user.id))) {
    redirect("/auth/legal-consent");
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) || null;

  const planDetails = await getPlanDetails();

  // Admin panel gate: maintenance (non-admins) and suspension → maintenance
  // page; banners for the effective plan. One cheap definer RPC per render.
  const gate = await getRequestGate(await createClient(), planDetails.plan);
  // "unavailable" only blocks mutations (requireActionUser); /odrzavanje would bounce back.
  const blocked = gateBlocks(gate);
  if (blocked && blocked !== "unavailable") {
    redirect("/odrzavanje");
  }

  const supabase = await createClient();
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
