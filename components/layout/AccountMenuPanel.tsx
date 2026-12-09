"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CreditCard, GraduationCap, LifeBuoy, LogOut, ShieldCheck, Store, Users, type LucideIcon } from "lucide-react";
import { useSignOut } from "@/components/auth/SignOutButton";
import { UserAvatar } from "@/components/ui/Avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { appShellSr } from "@/lib/i18n/app-shell";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { planDisplayName } from "@/lib/plan/entitlements";
import { SUPPORT_PATH } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import { AccountTrigger, type AccountMenuProps } from "./AccountMenu";
import { formatBadge, isCookRole, MY_ACCOUNT_HREF } from "./nav-routes";

const copy = appShellSr.accountMenu;
const nav = settingsPagesSr.nav;
const HOLD_MS = 1200;

type Entry = { href: string; label: string; icon: LucideIcon; value?: string; staffOnly?: boolean };

/**
 * Account menu after kokonut UI's "profile dropdown": avatar card opens a
 * panel with the person, the Podešavanja tabs, help links and a
 * hold-to-confirm Odjavi se. Loaded lazily by AccountMenu.
 */
export function AccountMenuPanel({ shell, supportUnread = 0, variant, openOnMount = false }: AccountMenuProps & { openOnMount?: boolean }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!openOnMount) return;
    // The click that loaded this panel landed on the placeholder trigger: open now (showPopover is idempotent).
    const trigger = triggerRef.current;
    const content = trigger && document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    trigger?.focus();
    if (content && !content.matches(":popover-open")) content.showPopover();
  }, [openOnMount]);

  const staff = !isCookRole(shell.role);
  const verified = shell.plan !== "free";
  const settings: Entry[] = [
    { href: MY_ACCOUNT_HREF, label: nav.nalog, icon: ShieldCheck },
    { href: "/settings/restoran", label: nav.restoran, icon: Store, staffOnly: true },
    { href: "/settings/tim", label: nav.tim, icon: Users, staffOnly: true },
    { href: "/settings/paket", label: nav.paket, icon: CreditCard, value: planDisplayName(shell.plan), staffOnly: true },
  ];
  const help: Entry[] = [
    { href: SUPPORT_PATH, label: copy.support, icon: LifeBuoy, value: supportUnread > 0 ? formatBadge(supportUnread) ?? undefined : undefined },
    { href: TUTORIAL_PATH, label: copy.tutorial, icon: GraduationCap },
  ];
  const item = ({ href, label, icon: Icon, value }: Entry) => (
    <DropdownMenuItem key={href} render={<Link href={href} prefetch={false} />} className="tp-acct-item">
      <Icon aria-hidden="true" />
      <span className="flex-1 truncate">{label}</span>
      {value ? <span className="tp-acct-value">{value}</span> : null}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <AccountTrigger shell={shell} variant={variant} ref={triggerRef} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={variant === "sidebar" ? "top" : "bottom"} align={variant === "sidebar" ? "start" : "end"} sideOffset={8} className="tp-acct">
        <div className="tp-acct-head">
          <UserAvatar src={shell.avatarUrl} initials={shell.initials} size={40} verified={verified} verifiedLabel={copy.verified} />
          <span className="min-w-0 flex-1">
            <b>{shell.displayName}</b>
            {shell.email ? <small>{shell.email}</small> : null}
          </span>
          <span className="tp-acct-plan">{planDisplayName(shell.plan)}</span>
        </div>
        <DropdownMenuSeparator />
        {settings.filter((entry) => staff || !entry.staffOnly).map(item)}
        <DropdownMenuSeparator />
        {help.map(item)}
        <DropdownMenuSeparator />
        <HoldSignOut />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Odjavi se fires only after a press-and-hold (pointer, Enter or Space), so a stray tap never signs out. */
function HoldSignOut() {
  const { loading, signOut } = useSignOut();
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const done = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function start() {
    if (holding || done.current) return;
    setNudge(false);
    setHolding(true);
    timer.current = window.setTimeout(() => { done.current = true; void signOut(); }, HOLD_MS);
  }
  function stop() {
    if (done.current) return;
    window.clearTimeout(timer.current);
    setHolding(false);
  }
  const isHold = (key: string) => key === "Enter" || key === " ";

  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className="ui-menu-item tp-acct-signout"
      data-holding={holding || loading || undefined}
      style={{ "--hold": `${HOLD_MS}ms` } as CSSProperties}
      onPointerDown={(e) => { if (e.button === 0) start(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (isHold(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (isHold(e.key)) stop(); }}
      onClick={() => { if (!done.current) setNudge(true); }}
    >
      <LogOut aria-hidden="true" />
      <span className="flex-1">{copy.signOut}</span>
      <span className="tp-acct-value" aria-hidden="true">{nudge ? copy.keepHolding : copy.hold}</span>
      <span className="sr-only">{copy.holdSr}</span>
      <span className="tp-acct-fill" aria-hidden="true">
        <LogOut />
        <span className="flex-1">{copy.signOut}</span>
      </span>
    </button>
  );
}
