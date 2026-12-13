"use client";

import type { ReactElement, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, type Transition, type Variants } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { LockChip } from "@/components/plan/LockChip";
import { Tooltip } from "@/components/ui/Tooltip";
import { APP_NAME } from "@/lib/config/app";
import { appShellSr } from "@/lib/i18n/app-shell";
import {
  activeNavKey,
  formatBadge,
  groupedNavRoutes,
  isCookRole,
  navHref,
  navLabel,
  navLockPlan,
} from "./nav-routes";
import type { ShellContext } from "./shell-types";
import { AccountMenu } from "./AccountMenu";

export type SidebarNavProps = {
  shell: ShellContext;
  supportUnread?: number;
  /** Rail mode (icons only, tooltips); the shell owns and persists it. */
  collapsed?: boolean;
  onToggle?: () => void;
};

const MotionLink = motion.create(Link);
const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 };
const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.03 } } };
const rise: Variants = {
  hidden: { opacity: 0, x: -8 },
  show: { opacity: 1, x: 0, transition: { type: "spring", stiffness: 260, damping: 30 } },
};

/** Shared layoutId so the highlight slides between items on navigation. */
function ActivePill() {
  return <motion.span layoutId="tp-sidebar-pill" transition={spring} className="tp-sidebar-pill" aria-hidden="true" />;
}

function Count({ children }: { children: ReactNode }) {
  return (
    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.25 }} className="tp-count ml-auto">
      {children}
    </motion.span>
  );
}

/** Label tooltip only in rail mode, where the label is hidden. */
function RailTip({ label, collapsed, children }: { label: string; collapsed: boolean; children: ReactElement }) {
  // Keyed remount: motion.create(Link) keeps the first ref it gets, so the tooltip anchor must exist from mount.
  return <Tooltip key={collapsed ? "rail" : "full"} content={collapsed ? label : null} side="right" delay={150}>{children}</Tooltip>;
}

/** Desktop sidebar (≥1024 px): grouped modules, lock chips, Trebovanje badge, account card; collapses to a rail. */
export function SidebarNav({ shell, supportUnread = 0, collapsed = false, onToggle }: SidebarNavProps) {
  const pathname = usePathname() || "/dashboard";
  const active = activeNavKey(pathname, shell.role);
  const cook = isCookRole(shell.role);
  const badge = cook ? null : formatBadge(shell.trebovanjeCount);

  return (
    <aside
      id="app-sidebar"
      aria-label={appShellSr.sidebar}
      data-collapsed={collapsed ? "" : undefined}
      className="tp-sidebar fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar)] flex-col lg:flex"
    >
      <div className="tp-sidebar-head">
        <Link
          href={cook ? "/shift" : "/dashboard"}
          aria-label={APP_NAME}
          className="focus-ring flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-1.5 no-underline"
        >
          <LogoMark className="size-[30px] shrink-0" />
          <span className="tp-sidebar-text truncate text-ui-lg font-bold tracking-[-0.01em] text-text">{APP_NAME}</span>
        </Link>
        {onToggle ? (
          <Tooltip content={collapsed ? appShellSr.sidebarExpand : appShellSr.sidebarCollapse} side="right" delay={150}>
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? appShellSr.sidebarExpand : appShellSr.sidebarCollapse}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              className="tp-sidebar-toggle focus-ring"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden="true" /> : <PanelLeftClose className="size-[18px]" aria-hidden="true" />}
            </button>
          </Tooltip>
        ) : null}
      </div>

      <motion.nav
        aria-label={appShellSr.mainNav}
        variants={stagger}
        initial="hidden"
        animate="show"
        className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1"
      >
        {groupedNavRoutes(shell.role).map(({ group, routes }) => (
          <motion.div key={group} variants={stagger} role="group" aria-label={appShellSr.groups[group]} className="flex flex-col gap-px">
            <motion.p variants={rise} aria-hidden="true" className="tp-sidebar-group">{appShellSr.groups[group]}</motion.p>
            {routes.map((route) => {
              const isActive = active === route.key;
              const Icon = route.icon;
              const lock = navLockPlan(route, shell.plan, shell.role);
              const label = navLabel(route, shell.role);
              if (route.soon) {
                return (
                  <RailTip key={route.key} label={`${label} · ${appShellSr.soon}`} collapsed={collapsed}>
                    <motion.div variants={rise} aria-disabled="true" tabIndex={collapsed ? 0 : undefined} aria-label={collapsed ? `${label}, ${appShellSr.soon}` : undefined} className="tp-sidebar-item cursor-not-allowed opacity-60">
                      <Icon className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.8} />
                      <span className="tp-sidebar-text truncate">{label}</span>
                      <span className="tp-sidebar-text tp-lock ml-auto">{appShellSr.soon}</span>
                    </motion.div>
                  </RailTip>
                );
              }
              return (
                <RailTip key={route.key} label={label} collapsed={collapsed}>
                  <MotionLink
                    href={navHref(route, shell.role)}
                    variants={rise}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={collapsed ? label : undefined}
                    className="tp-sidebar-item focus-ring"
                  >
                    {isActive ? <ActivePill /> : null}
                    <Icon className="size-5 shrink-0" aria-hidden="true" strokeWidth={isActive ? 2.2 : 1.8} />
                    <span className="tp-sidebar-text truncate">{label}</span>
                    {lock ? (
                      <LockChip plan={lock} className="tp-sidebar-text ml-auto" />
                    ) : route.key === "trebovanje" && badge ? (
                      <Count>{badge}</Count>
                    ) : null}
                  </MotionLink>
                </RailTip>
              );
            })}
          </motion.div>
        ))}
      </motion.nav>

      {/* Tutorijal, Podrška and the venue live in the top bar (Foodrino V2). */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-auto flex flex-col gap-2 pt-3">
        {shell.isAdmin ? (
          <RailTip label={appShellSr.admin} collapsed={collapsed}>
            <MotionLink variants={rise} href="/admin" aria-label={collapsed ? appShellSr.admin : undefined} className="tp-sidebar-item focus-ring">
              <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
              <span className="tp-sidebar-text">{appShellSr.admin}</span>
            </MotionLink>
          </RailTip>
        ) : null}
        <motion.div variants={rise}>
          <AccountMenu shell={shell} supportUnread={supportUnread} variant="sidebar" />
        </motion.div>
      </motion.div>
    </aside>
  );
}

