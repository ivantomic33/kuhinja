"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { OfflineRoleGuard } from "@/components/offline/OfflineRoleGuard";
import { InstallHint } from "@/components/pwa/InstallHint";
import { PlanBootstrap } from "@/components/plan/PlanBootstrap";
import { PlanProvider } from "@/components/plan/PlanProvider";
import { ToastProvider } from "@/components/ui/Toast";
import type { PlanQueryResult } from "@/lib/hooks/usePlan";
import { appShellSr } from "@/lib/i18n/app-shell";
import { cn } from "@/lib/utils/cn";
import { BottomNav } from "./BottomNav";
import { MobileTopBar } from "./MobileTopBar";
import { SidebarNav } from "./SidebarNav";
import type { ShellContext } from "./shell-types";

export type AppShellProps = {
  children: ReactNode;
  shell: ShellContext;
  /** Server-resolved plan seed for React Query (avoids client waterfall). */
  initialPlan?: PlanQueryResult | null;
  /** Admin panel banners for the user's effective plan (server-rendered slot). */
  banners?: ReactNode;
};

/**
 * Redesigned app shell: ≥1024 px fixed 248 px sidebar (no rail, D24);
 * ≤1023 px sticky top bar + role-based bottom nav (+ Još sheet for šef).
 */
export function AppShell({
  children,
  shell,
  initialPlan = null,
  banners = null,
}: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-background text-text">
      <OfflineRoleGuard role={shell.role} workspaceKey={shell.workspaceId ?? "none"} />
      <a href="#main" className="tp-skip-link">{appShellSr.skipToContent}</a>
      <SidebarNav shell={shell} />
      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-sidebar">
        <MobileTopBar shell={shell} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <div className={cn("app-content", (pathname === "/skladiste" || pathname === "/trebovanje") && "app-content-stock")}>
            {banners}
            {pathname !== "/dashboard" ? <div className="mb-4 empty:hidden"><InstallHint /></div> : null}
            <PlanProvider>
              {initialPlan ? <PlanBootstrap initial={initialPlan} /> : null}
              <ToastProvider>{children}</ToastProvider>
            </PlanProvider>
            {pathname === "/dashboard" ? <div className="mt-6 empty:hidden"><InstallHint /></div> : null}
          </div>
        </main>
      </div>
      <BottomNav shell={shell} />
    </div>
  );
}
