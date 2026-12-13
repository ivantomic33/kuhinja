"use client";

import Link from "next/link";
import { Bell, Building2, CircleHelp, ClipboardList, Inbox, Plus, ReceiptText, Search, Truck, Upload, type LucideIcon } from "lucide-react";
import type { MouseEvent } from "react";
import { LogoMark } from "@/components/brand/LogoMark";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";
import { APP_NAME } from "@/lib/config/app";
import { appShellSr } from "@/lib/i18n/app-shell";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, planDisplayName } from "@/lib/plan/entitlements";
import { SUPPORT_PATH, unreadSupportLabel } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import { formatBadge, isCookRole, navRoute, navRoutesForRole, type NavKey } from "./nav-routes";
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

const Q = appShellSr.quick;
/** Quick actions: shortcuts to existing screens only (no create routes exist); each is gated by its route's role rule. */
const QUICK: ReadonlyArray<{ key: NavKey; href: string; label: string; icon: LucideIcon }> = [
  { key: "skladiste", href: "/skladiste?prodaja=1", label: Q.sale, icon: ReceiptText },
  { key: "uvoz", href: "/uvoz", label: Q.import, icon: Upload },
  { key: "narudzbenice", href: navRoute("narudzbenice").href, label: Q.order, icon: Truck },
  { key: "trebovanje", href: navRoute("trebovanje").href, label: Q.request, icon: Inbox },
  { key: "smena", href: navRoute("smena").href, label: Q.shift, icon: ClipboardList },
];

/** Links inside the native popover keep the bar mounted on client navigation, so close it by hand. */
function closePopover(event: MouseEvent<HTMLElement>) {
  event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
}

/**
 * App top bar on every width: search (≥1024, the sidebar has the logo), support bell,
 * tutorial help, venue pill (no switcher, D21) and the account menu.
 */
export function TopBar({ shell, supportUnread = 0 }: { shell: ShellContext; supportUnread?: number }) {
  const cook = isCookRole(shell.role);
  const allowed = new Set(navRoutesForRole(shell.role).map((route) => route.key));
  const quick = QUICK.filter((action) => allowed.has(action.key));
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
        aria-label={appShellSr.searchField}
        aria-keyshortcuts="Control+K Meta+K"
        className="tp-topbar-btn tp-topbar-search focus-ring"
      >
        <Search className="size-[18px] shrink-0" aria-hidden="true" />
        <span className="tp-topbar-search-label" aria-hidden="true">{sr.ui.commandPalette.trigger}</span>
        <kbd className="tp-topbar-search-kbd" aria-hidden="true">Ctrl K</kbd>
      </button>
      {/* Spacer: OfflineIndicator renders nothing while online, so it cannot carry ml-auto. */}
      <span className="flex-1" aria-hidden="true" />
      <OfflineIndicator />
      {quick.length ? (
        <>
          <button
            type="button"
            popoverTarget="tp-quick"
            aria-label={Q.open}
            className="tp-quick-btn focus-ring"
          >
            <Plus className="size-[18px]" aria-hidden="true" />
            <span className="max-sm:sr-only">{Q.label}</span>
          </button>
          <div id="tp-quick" popover="auto" aria-label={Q.open} className="tp-quick-pop">
            {quick.map(({ key, href, label, icon: Icon }) => (
              <Link key={key} href={href} onClick={closePopover} className="tp-quick-item focus-ring">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </>
      ) : null}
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
