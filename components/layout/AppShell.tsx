"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { OfflineRoleGuard } from "@/components/offline/OfflineRoleGuard";
import { InstallHint } from "@/components/pwa/InstallHint";
import { PlanBootstrap } from "@/components/plan/PlanBootstrap";
import { PlanProvider } from "@/components/plan/PlanProvider";
import { useSupportUnread } from "@/components/support/useSupportUnread";
import { TutorialPromo } from "@/components/tutorial/TutorialPromo";
import { ToastProvider } from "@/components/ui/Toast";
import type { PlanQueryResult } from "@/lib/hooks/usePlan";
import { appShellSr } from "@/lib/i18n/app-shell";
import { SUPPORT_PATH, unreadSupportLabel } from "@/lib/support/tickets";
import { cn } from "@/lib/utils/cn";
import { BottomNav } from "./BottomNav";
import { CommandPalette } from "./CommandPalette";
import { MobileTopBar } from "./MobileTopBar";
import { SidebarNav } from "./SidebarNav";
import type { ShellContext } from "./shell-types";

export type AppShellProps = {
  children: ReactNode;
  shell: ShellContext;
  supportUserId?: string;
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
  supportUserId,
  initialPlan = null,
  banners = null,
}: AppShellProps) {
  const pathname = usePathname();
  const supportUnread = useSupportUnread(supportUserId);

  return (
    <div className="min-h-dvh bg-background text-text">
      <OfflineRoleGuard role={shell.role} workspaceKey={shell.workspaceId ?? "none"} />
      <a href="#main" className="tp-skip-link">{appShellSr.skipToContent}</a>
      <SidebarNav shell={shell} supportUnread={supportUnread} />
      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-sidebar">
        <MobileTopBar shell={shell} supportUnread={supportUnread} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <div className={cn("app-content", (pathname === "/skladiste" || pathname === "/trebovanje") && "app-content-stock")}>
            <div role="status">
              {supportUnread > 0 ? (
                <Link href={SUPPORT_PATH} prefetch={false}
                  className="focus-ring mb-4 flex min-h-11 items-center rounded-lg border border-accent/40 bg-surface px-3 text-sm font-semibold text-text">
                  {unreadSupportLabel(supportUnread)}
                </Link>
              ) : null}
            </div>
            {banners}
            {pathname === "/dashboard" || pathname?.startsWith("/shift") ? <TutorialPromo /> : null}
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
      <CommandPalette shell={shell} />
    </div>
  );
}
