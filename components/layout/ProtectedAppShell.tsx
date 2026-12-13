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
import { cookies } from "next/headers";
import { SIDEBAR_COOKIE } from "@/components/layout/shell-types";
import { getEntitlements } from "@/lib/plan/entitlements";

/** Shared authenticated shell for app routes and standalone pages like /premium. */
export default async function ProtectedAppShell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  // Independent read-only lookups run together instead of one round trip each.
  // Admin panel gate: maintenance (non-admins) and suspension → maintenance
  // page; banners for the effective plan. One cheap definer RPC per render.
  const planDetailsPromise = getPlanDetails();
  const gatePromise = planDetailsPromise.then((details) => getRequestGate(supabase, details.plan));
  const displayName =
    (user.user_metadata?.full_name as string | undefined) || null;
  // Shell reads (workspace, profile, venues) only need the user, so they start now
  // instead of after the consent and gate checks; plan/admin are filled in when ready.
  const shellPromise = loadShellContext(supabase, {
    userId: user.id,
    email: user.email ?? null,
    metadataName: displayName,
    plan: planDetailsPromise.then((details) => details.plan),
    isAdmin: gatePromise.then((gate) => gate.isAdmin),
  });
  // Marks the promise handled when a redirect below abandons it; the await still throws.
  shellPromise.catch(() => null);
  const consented = await hasRequiredConsents(supabase, user.id);
  // Every provider: a missing or outdated terms/privacy acceptance goes to the accept page first.
  if (!consented) {
    gatePromise.catch(() => null);
    redirect("/auth/legal-consent");
  }

  const [planDetails, gate] = await Promise.all([planDetailsPromise, gatePromise]);
  // "unavailable" only blocks mutations (requireActionUser); /odrzavanje would bounce back.
  const blocked = gateBlocks(gate);
  if (blocked && blocked !== "unavailable") {
    redirect("/odrzavanje");
  }

  const [shell, cookieStore] = await Promise.all([shellPromise, cookies()]);
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "rail";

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
          sidebarCollapsed={sidebarCollapsed}
          banners={gate.banners.length ? <AppBanners banners={gate.banners} /> : null}
        >
          {children}
        </AppShell>
      </MotionProvider>
    </AppQueryProvider>
  );
}
