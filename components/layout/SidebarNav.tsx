"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, type Transition, type Variants } from "framer-motion";
import { Search, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { LockChip } from "@/components/plan/LockChip";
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
import { openCommandPalette } from "./CommandPalette";
import * as sr from "@/lib/i18n/sr";

export type SidebarNavProps = { shell: ShellContext; supportUnread?: number };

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

/** Desktop sidebar (≥1024 px): 4 groups, lock chips, Trebovanje badge, account card. */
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
              if (route.soon) {
                return (
                  <motion.div key={route.key} variants={rise} aria-disabled="true" className="tp-sidebar-item cursor-not-allowed opacity-60">
                    <Icon className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.8} />
                    <span className="truncate">{navLabel(route, shell.role)}</span>
                    <span className="tp-lock ml-auto">{appShellSr.soon}</span>
                  </motion.div>
                );
              }
              return (
                <MotionLink
                  key={route.key}
                  href={navHref(route, shell.role)}
                  variants={rise}
                  aria-current={isActive ? "page" : undefined}
                  className="tp-sidebar-item focus-ring"
                >
                  {isActive ? <ActivePill /> : null}
                  <Icon className="size-5 shrink-0" aria-hidden="true" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="truncate">{navLabel(route, shell.role)}</span>
                  {lock ? (
                    <LockChip plan={lock} className="ml-auto" />
                  ) : route.key === "trebovanje" && badge ? (
                    <Count>{badge}</Count>
                  ) : null}
                </MotionLink>
              );
            })}
          </motion.div>
        ))}
      </motion.nav>

      {/* Tutorijal, Podrška and the venue live in the top bar (Foodrino V2). */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-auto flex flex-col gap-2 pt-3">
        {shell.isAdmin ? (
          <MotionLink variants={rise} href="/admin" className="tp-sidebar-item focus-ring">
            <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
            <span>{appShellSr.admin}</span>
          </MotionLink>
        ) : null}
        <motion.div variants={rise}>
          <AccountMenu shell={shell} supportUnread={supportUnread} variant="sidebar" />
        </motion.div>
      </motion.div>
    </aside>
  );
}

