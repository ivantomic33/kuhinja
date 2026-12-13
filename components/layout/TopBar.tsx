"use client";

import Link from "next/link";
import { Bell, Building2, CircleHelp, Search } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";
import { APP_NAME } from "@/lib/config/app";
import { appShellSr } from "@/lib/i18n/app-shell";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, planDisplayName } from "@/lib/plan/entitlements";
import { SUPPORT_PATH, unreadSupportLabel } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import { formatBadge, isCookRole } from "./nav-routes";
import { AccountMenu } from "./AccountMenu";
import { openCommandPalette } from "./CommandPalette";
import type { ShellContext } from "./shell-types";

/** Sub-line under the venue name (D21: no switcher). */
export function venueSubline(shell: Pick<ShellContext, "role" | "plan" | "venueCount">): string {
  if (isCookRole(shell.role)) return appShellSr.venueCook;
  if (getEntitlements(shell.plan).maxLocations > 1 && shell.venueCount > 1) {
    return appShellSr.venueCount.replace("{n}", String(shell.venueCount));
  }
  return appShellSr.venuePlan.replace("{plan}", planDisplayName(shell.plan));
}

/**
 * App top bar on every width: search (≥1024, the sidebar has the logo), support bell,
 * tutorial help, venue pill (no switcher, D21) and the account menu.
 */
export function TopBar({ shell, supportUnread = 0 }: { shell: ShellContext; supportUnread?: number }) {
  const cook = isCookRole(shell.role);
  const venue = shell.venueName ?? appShellSr.venueLabel;
  const venueInner = (
    <>
      <Building2 className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{venue}</span>
    </>
  );
  return (
    <header className="tp-topbar">
      <Link
        href={cook ? "/shift" : "/dashboard"}
        aria-label={APP_NAME}
        className="focus-ring flex min-h-11 items-center gap-2 rounded-lg no-underline lg:hidden"
      >
        <LogoMark className="size-7" />
        <span className="text-ui-md font-bold tracking-tight text-text max-[380px]:sr-only">{APP_NAME}</span>
      </Link>
      <button
        type="button"
        onClick={openCommandPalette}
        aria-label={sr.ui.commandPalette.trigger}
        aria-keyshortcuts="Control+K Meta+K"
        className="tp-topbar-btn tp-topbar-search focus-ring"
      >
        <Search className="size-[18px]" aria-hidden="true" />
      </button>
      {/* Spacer: OfflineIndicator renders nothing while online, so it cannot carry ml-auto. */}
      <span className="flex-1" aria-hidden="true" />
      <OfflineIndicator />
      <Link href={SUPPORT_PATH} prefetch={false} aria-label={unreadSupportLabel(supportUnread)} className="tp-topbar-btn focus-ring">
        <Bell className="size-[18px]" aria-hidden="true" />
        {supportUnread > 0 ? <span className="tp-topbar-dot">{formatBadge(supportUnread)}</span> : null}
      </Link>
      <Link href={TUTORIAL_PATH} aria-label={appShellSr.tutorial} className="tp-topbar-btn focus-ring">
        <CircleHelp className="size-[18px]" aria-hidden="true" />
      </Link>
      {cook ? (
        <span className="tp-venue-pill" title={`${venue} · ${venueSubline(shell)}`}>{venueInner}</span>
      ) : (
        <Link href="/settings/restoran" prefetch={false} className="tp-venue-pill focus-ring" title={`${venue} · ${venueSubline(shell)}`}>
          {venueInner}
        </Link>
      )}
      <AccountMenu shell={shell} supportUnread={supportUnread} variant="topbar" />
    </header>
  );
}
