"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronRight, GraduationCap, LifeBuoy, Search, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { LockChip } from "@/components/plan/LockChip";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";
import { APP_NAME } from "@/lib/config/app";
import { appShellSr } from "@/lib/i18n/app-shell";
import { getEntitlements, planDisplayName } from "@/lib/plan/entitlements";
import { SUPPORT_PATH, unreadSupportLabel } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import {
  activeNavKey,
  formatBadge,
  groupedNavRoutes,
  isCookRole,
  MY_ACCOUNT_HREF,
  navHref,
  navLabel,
  navLockPlan,
} from "./nav-routes";
import type { ShellContext } from "./shell-types";
import { openCommandPalette } from "./CommandPalette";
import { sr } from "@/lib/i18n/sr";
import { Tooltip } from "@/components/ui/Tooltip";

export type SidebarNavProps = { shell: ShellContext; supportUnread?: number };

/** Sub-line under the venue name in the sidebar foot (D21: no switcher). */
export function venueSubline(shell: Pick<ShellContext, "role" | "plan" | "venueCount">): string {
  if (isCookRole(shell.role)) return appShellSr.venueCook;
  if (getEntitlements(shell.plan).maxLocations > 1 && shell.venueCount > 1) {
    return appShellSr.venueCount.replace("{n}", String(shell.venueCount));
  }
  return appShellSr.venuePlan.replace("{plan}", planDisplayName(shell.plan));
}

/** Desktop sidebar (≥1024 px): 4 groups, lock chips, Trebovanje badge, venue + user cards. */
export function SidebarNav({ shell, supportUnread = 0 }: SidebarNavProps) {
  const pathname = usePathname() || "/dashboard";
  const active = activeNavKey(pathname, shell.role);
  const cook = isCookRole(shell.role);
  const badge = cook ? null : formatBadge(shell.trebovanjeCount);

  return (
    <aside
      id="app-sidebar"
      aria-label={appShellSr.sidebar}
      className="tp-sidebar fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar)] flex-col lg:flex"
    >
      <Link
        href={cook ? "/shift" : "/dashboard"}
        aria-label={APP_NAME}
        className="focus-ring mb-1.5 flex min-h-11 items-center gap-3 rounded-lg px-1.5 no-underline"
      >
        <LogoMark className="size-[30px]" />
        <span className="truncate text-ui-lg font-bold tracking-[-0.01em] text-text">{APP_NAME}</span>
        <span className="ml-auto"><OfflineIndicator /></span>
      </Link>

      <button
        type="button"
        onClick={openCommandPalette}
        aria-keyshortcuts="Control+K Meta+K"
        className="tp-cmdk-trigger focus-ring"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">{sr.ui.commandPalette.trigger}</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>

      <nav aria-label={appShellSr.mainNav} className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1">
        {groupedNavRoutes(shell.role).map(({ group, routes }) => (
          <div key={group} role="group" aria-label={appShellSr.groups[group]} className="flex flex-col gap-px">
            <p aria-hidden="true" className="tp-sidebar-group">{appShellSr.groups[group]}</p>
            {routes.map((route) => {
              const isActive = active === route.key;
              const Icon = route.icon;
              const lock = navLockPlan(route, shell.plan, shell.role);
              return (
                <Link
                  key={route.key}
                  href={navHref(route, shell.role)}
                  aria-current={isActive ? "page" : undefined}
                  className="tp-sidebar-item focus-ring"
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="truncate">{navLabel(route, shell.role)}</span>
                  {lock ? (
                    <LockChip plan={lock} className="ml-auto" />
                  ) : route.key === "trebovanje" && badge ? (
                    <span className="tp-count ml-auto">{badge}</span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2 pt-3">
        <Link href={TUTORIAL_PATH} aria-current={pathname === TUTORIAL_PATH ? "page" : undefined} className="tp-sidebar-item focus-ring">
          <GraduationCap className="size-5 shrink-0" aria-hidden="true" />
          <span>{appShellSr.tutorial}</span>
        </Link>
        <Link href={SUPPORT_PATH} prefetch={false} aria-current={pathname === SUPPORT_PATH ? "page" : undefined}
          aria-label={unreadSupportLabel(supportUnread)} className="tp-sidebar-item focus-ring">
          <LifeBuoy className="size-5 shrink-0" aria-hidden="true" />
          <span>Podrška</span>
          {supportUnread > 0 ? <Tooltip content={unreadSupportLabel(supportUnread)} side="right"><span className="tp-count ml-auto">{formatBadge(supportUnread)}</span></Tooltip> : null}
        </Link>
        {shell.isAdmin ? (
          <Link href="/admin" className="tp-sidebar-item focus-ring">
            <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
            <span>{appShellSr.admin}</span>
          </Link>
        ) : null}
        <div className="tp-foot-card" aria-label={appShellSr.venueLabel}>
          <span className="tp-foot-icon" aria-hidden="true"><Building2 className="size-[18px]" /></span>
          <span className="min-w-0 flex-1">
            <b>{shell.venueName ?? appShellSr.venueLabel}</b>
            <small>{venueSubline(shell)}</small>
          </span>
        </div>
        <Link href={MY_ACCOUNT_HREF} className="tp-foot-card focus-ring no-underline">
          <span className="tp-avatar" aria-hidden="true">{shell.initials}</span>
          <span className="min-w-0 flex-1">
            <b>{shell.displayName}</b>
            <small>{shell.roleLabel}</small>
          </span>
          <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

