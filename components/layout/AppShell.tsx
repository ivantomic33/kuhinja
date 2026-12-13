"use client";

import { useCallback, useState, type ReactNode } from "react";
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
import { BottomNav } from "./BottomNav";
import { CommandPalette } from "./CommandPalette";
import { PageIntro } from "./PageIntro";
import { SidebarNav } from "./SidebarNav";
import { TopBar } from "./TopBar";
import { SIDEBAR_COOKIE, type ShellContext } from "./shell-types";

export type AppShellProps = {
  children: ReactNode;
  shell: ShellContext;
  supportUserId?: string;
  /** Server-resolved plan seed for React Query (avoids client waterfall). */
  initialPlan?: PlanQueryResult | null;
  /** Admin panel banners for the user's effective plan (server-rendered slot). */
  banners?: ReactNode;
  /** Desktop sidebar starts as a rail (from the SIDEBAR_COOKIE, read on the server). */
  sidebarCollapsed?: boolean;
};

/**
 * App shell: sticky top bar on every width; ≥1024 px fixed sidebar (248 px, or a 76 px
 * icon rail the user toggles and we persist in a cookie); ≤1023 px role-based bottom nav (+ Još sheet for šef).
 */
export function AppShell({
  children,
  shell,
  supportUserId,
  initialPlan = null,
  banners = null,
  sidebarCollapsed = false,
}: AppShellProps) {
  const pathname = usePathname();
  const supportUnread = useSupportUnread(supportUserId);
  const [collapsed, setCollapsed] = useState(sidebarCollapsed);
  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "rail" : "full"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  return (
    <div className="tp-backdrop min-h-dvh bg-background text-text" data-sidebar={collapsed ? "rail" : undefined}>
      <OfflineRoleGuard role={shell.role} workspaceKey={shell.workspaceId ?? "none"} />
      <a href="#main" className="tp-skip-link">{appShellSr.skipToContent}</a>
      <SidebarNav shell={shell} supportUnread={supportUnread} collapsed={collapsed} onToggle={toggleSidebar} />
      <div className="tp-shell-main flex min-h-dvh min-w-0 flex-col lg:pl-sidebar">
        <TopBar shell={shell} supportUnread={supportUnread} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <div className="app-content">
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
      <PageIntro />
    </div>
  );
}
