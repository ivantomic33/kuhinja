"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChevronRight, CreditCard, ShieldCheck, Store, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

const S = settingsPagesSr;

type Key = keyof typeof S.sectionLead;
type Item = { key: Key; href: string; label: string; icon: LucideIcon; danger?: boolean };
type Group = { label: string; items: Item[] };

const RESTORAN: Item = { key: "restoran", href: "/settings/restoran", label: S.nav.restoran, icon: Store };
const TIM: Item = { key: "tim", href: "/settings/tim", label: S.nav.tim, icon: Users };
const PAKET: Item = { key: "paket", href: "/settings/paket", label: S.nav.paket, icon: CreditCard };
const NALOG: Item = { key: "nalog", href: "/settings/nalog", label: S.nav.nalog, icon: ShieldCheck };
const DANGER: Item = { key: "opasna", href: "/settings/opasna-zona", label: S.nav.opasna, icon: TriangleAlert, danger: true };
const ALL = [RESTORAN, TIM, PAKET, NALOG, DANGER];

/** Settings sidebar nav: grouped column ≥1024 px, one scrolling tab row below. Server pages keep their own role guards. */
export function SettingsNav({ showDanger }: { showDanger: boolean }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // Mobile tab row: keep the active tab visible instead of off-screen right.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: active.offsetLeft - nav.offsetLeft - 16 });
  }, [pathname]);

  const groups: Group[] = [
    { label: S.groups.org, items: [RESTORAN, TIM, PAKET] },
    { label: S.groups.account, items: [NALOG] },
    ...(showDanger ? [{ label: S.groups.advanced, items: [DANGER] }] : []),
  ];

  return (
    <nav ref={navRef} className="stx-nav" aria-label={S.navAria}>
      {groups.map((group) => (
        <div key={group.label} className="stx-nav-group">
          <p className="stx-nav-label" aria-hidden="true">{group.label}</p>
          <ul className="stx-nav-list">
            {group.items.map(({ href, label, icon: Icon, danger }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn("stx-nav-link focus-ring", active && "is-active", danger && "is-danger")}
                  >
                    <Icon className="stx-nav-ic" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Compact page header: breadcrumb, title of the active section and its one-line description. */
export function SettingsHeader() {
  const pathname = usePathname();
  const item = ALL.find((i) => pathname === i.href);
  if (!item) return null;
  return (
    <header className="stx-head">
      <ol className="stx-crumbs" aria-label={S.crumbsAria}>
        <li>{S.title}</li>
        <li aria-hidden="true"><ChevronRight /></li>
        <li aria-current="page">{item.label}</li>
      </ol>
      <h1 className="stx-title">{item.label}</h1>
      <p className="stx-lead">{S.sectionLead[item.key]}</p>
    </header>
  );
}
