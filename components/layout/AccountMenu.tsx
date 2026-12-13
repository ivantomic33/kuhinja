"use client";

import { useState, type ButtonHTMLAttributes, type ComponentType, type Ref } from "react";
import { ChevronsUpDown } from "lucide-react";
import { UserAvatar } from "@/components/ui/Avatar";
import { appShellSr } from "@/lib/i18n/app-shell";
import { planDisplayName } from "@/lib/plan/entitlements";
import type { ShellContext } from "./shell-types";

const copy = appShellSr.accountMenu;

export type AccountMenuProps = { shell: ShellContext; supportUnread?: number; variant: "sidebar" | "topbar" };
type PanelComponent = ComponentType<AccountMenuProps & { openOnMount?: boolean }>;

// The panel (dropdown, Podešavanja copy, sign-out + cache wipe) sits in every app route's layout,
// so it loads on first intent instead of with the shell (first-load JS budget).
let panel: Promise<PanelComponent> | undefined;
function loadPanel() {
  panel ??= import("./AccountMenuPanel").then(
    (m) => m.AccountMenuPanel,
    (error) => { panel = undefined; throw error; },
  );
  return panel;
}

type TriggerProps = Omit<AccountMenuProps, "supportUnread"> & ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> };

/** Avatar card (sidebar foot) or avatar button (mobile top bar); DropdownMenuTrigger clones its props onto it. */
export function AccountTrigger({ shell, variant, ...button }: TriggerProps) {
  const verified = shell.plan !== "free";
  const plan = <span className="tp-acct-plan">{planDisplayName(shell.plan)}</span>;
  return variant === "sidebar" ? (
    <button type="button" className="tp-foot-card tp-acct-trigger focus-ring" aria-label={`${shell.displayName}, ${copy.open}`} {...button}>
      <UserAvatar src={shell.avatarUrl} initials={shell.initials} size={34} verified={verified} verifiedLabel={copy.verified} />
      <span className="min-w-0 flex-1 text-left">
        <b>{shell.displayName}</b>
        <small>{shell.roleLabel}</small>
      </span>
      {plan}
      <ChevronsUpDown className="size-4 shrink-0 text-text-3" aria-hidden="true" />
    </button>
  ) : (
    <button type="button" className="tp-acct-avatar-btn focus-ring" aria-label={`${shell.displayName}, ${copy.open}`} {...button}>
      <UserAvatar src={shell.avatarUrl} initials={shell.initials} size={36} verified={verified} verifiedLabel={copy.verified} />
      {/* Name + plan beside the avatar on desktop only; mobile keeps the bare avatar. */}
      <span className="tp-acct-who max-lg:hidden">
        <b>{shell.displayName}</b>
        <small>{shell.roleLabel}</small>
      </span>
      <span className="max-lg:hidden">{plan}</span>
    </button>
  );
}

/** Account menu: the trigger renders with the shell; the panel loads on hover/focus and opens on click or arrow keys. */
export function AccountMenu(props: AccountMenuProps) {
  const [Panel, setPanel] = useState<PanelComponent | null>(null);
  if (Panel) return <Panel {...props} openOnMount />;

  const open = () => { loadPanel().then((p) => setPanel(() => p), () => {}); };
  const prefetch = () => { loadPanel().catch(() => {}); };
  return (
    <AccountTrigger
      shell={props.shell}
      variant={props.variant}
      aria-haspopup="menu"
      aria-expanded={false}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      onClick={open}
      onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } }}
    />
  );
}
