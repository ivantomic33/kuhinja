"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LockChip } from "@/components/plan/LockChip";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { appShellSr } from "@/lib/i18n/app-shell";
import { cn } from "@/lib/utils/cn";
import {
  activeNavKey,
  bottomNavRoutes,
  formatBadge,
  isCookRole,
  matchesNavPath,
  moreSheetGroups,
  MY_ACCOUNT_HREF,
  navHref,
  navLabel,
  navLockPlan,
} from "./nav-routes";
import type { ShellContext } from "./shell-types";

/**
 * Bottom navigation (≤1023 px). Šef: Tabla, Sastojci, Recepti, Skladište, Još.
 * Kuvar: Smena, Moje smene, Recepti, Trebovanje (no Još; Moj nalog via avatar).
 */
export function BottomNav({ shell }: { shell: ShellContext }) {
  const pathname = usePathname() || "/dashboard";
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const cook = isCookRole(shell.role);
  const tabs = bottomNavRoutes(shell.role);
  const active = activeNavKey(pathname, shell.role);
  const inTabs = tabs.some((tab) => tab.key === active);
  const moreActive = !cook && !inTabs && (active !== null || matchesNavPath(pathname, MY_ACCOUNT_HREF));
  const badge = cook ? null : formatBadge(shell.trebovanjeCount);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop() {
      if (desktop.matches) setMoreOpen(false);
    }
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [moreOpen]);

  return (
    <>
      <nav aria-label={appShellSr.bottomNav} className="tp-bottomnav lg:hidden">
        {tabs.map((route) => {
          const Icon = route.icon;
          const isActive = active === route.key;
          return (
            <Link
              key={route.key}
              href={navHref(route, shell.role)}
              aria-current={isActive ? "page" : undefined}
              className="tp-bottomnav-item focus-ring"
            >
              <Icon className="size-5" aria-hidden="true" strokeWidth={isActive ? 2.2 : 1.8} />
              <span>{navLabel(route, shell.role)}</span>
            </Link>
          );
        })}
        {cook ? null : (
          <button
            ref={moreButton}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-current={moreActive ? "page" : undefined}
            onClick={() => setMoreOpen(true)}
            className="tp-bottomnav-item focus-ring"
          >
            <LayoutGrid className="size-5" aria-hidden="true" />
            <span>{appShellSr.more}</span>
          </button>
        )}
      </nav>
      {cook ? null : (
        <BottomSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={appShellSr.more}
          returnFocusRef={moreButton}
        >
          {moreSheetGroups(shell.role).map(({ group, routes }) => (
            <div key={group}>
              <p className="tp-sheet-group">{appShellSr.groups[group]}</p>
              <div className="tp-sheet-grid">
                {routes.map((route) => {
                  const Icon = route.icon;
                  const lock = navLockPlan(route, shell.plan, shell.role);
                  const isActive = active === route.key;
                  if (route.soon) {
                    return (
                      <div key={route.key} aria-disabled="true" className="tp-sheet-link cursor-not-allowed opacity-60">
                        <Icon className="size-5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{navLabel(route, shell.role)}</span>
                        <span className="tp-lock ml-auto">{appShellSr.soon}</span>
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={route.key}
                      href={navHref(route, shell.role)}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => setMoreOpen(false)}
                      className={cn("tp-sheet-link focus-ring")}
                    >
                      <Icon className="size-5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{navLabel(route, shell.role)}</span>
                      {lock ? (
                        <LockChip plan={lock} className="ml-auto" />
                      ) : route.key === "trebovanje" && badge ? (
                        <span className="tp-count ml-auto">{badge}</span>
                      ) : null}
                    </Link>
                  );
                })}
                {group === "sistem" ? (
                  <Link
                    href={MY_ACCOUNT_HREF}
                    aria-current={matchesNavPath(pathname, MY_ACCOUNT_HREF) ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className="tp-sheet-link focus-ring"
                  >
                    <UserRound className="size-5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{appShellSr.myAccount}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </BottomSheet>
      )}
    </>
  );
}
