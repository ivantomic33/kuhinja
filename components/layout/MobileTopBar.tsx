"use client";

import Link from "next/link";
import { Building2, GraduationCap, LifeBuoy } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";
import { APP_NAME } from "@/lib/config/app";
import { appShellSr } from "@/lib/i18n/app-shell";
import { SUPPORT_PATH, unreadSupportLabel } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import { formatBadge, isCookRole, MY_ACCOUNT_HREF } from "./nav-routes";
import type { ShellContext } from "./shell-types";

/** Mobile top bar (≤1023 px): logo, venue pill (no switcher, D21), avatar → Moj nalog. */
export function MobileTopBar({ shell, supportUnread = 0 }: { shell: ShellContext; supportUnread?: number }) {
  return (
    <header className="tp-topbar lg:hidden">
      <Link
        href={isCookRole(shell.role) ? "/shift" : "/dashboard"}
        aria-label={APP_NAME}
        className="focus-ring flex min-h-11 items-center gap-2 rounded-lg no-underline"
      >
        <LogoMark className="size-7" />
        <span className="text-ui-md font-bold tracking-tight text-text max-[380px]:sr-only">{APP_NAME}</span>
      </Link>
      <OfflineIndicator className="ml-auto" />
      <span className="tp-venue-pill" title={shell.venueName ?? undefined}>
        <Building2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{shell.venueName ?? appShellSr.venueLabel}</span>
      </span>
      <Link href={TUTORIAL_PATH} aria-label={appShellSr.tutorial}
        className="focus-ring grid size-11 shrink-0 place-items-center rounded-lg text-text">
        <GraduationCap className="size-5" aria-hidden="true" />
      </Link>
      <Link href={SUPPORT_PATH} prefetch={false} aria-label={unreadSupportLabel(supportUnread)}
        className="focus-ring relative grid size-11 shrink-0 place-items-center rounded-lg text-text">
        <LifeBuoy className="size-5" aria-hidden="true" />
        {supportUnread > 0 ? <span className="tp-count absolute right-0 top-0">{formatBadge(supportUnread)}</span> : null}
      </Link>
      <Link href={MY_ACCOUNT_HREF} aria-label={appShellSr.myAccount} className="tp-avatar focus-ring no-underline">
        {shell.initials}
      </Link>
    </header>
  );
}
