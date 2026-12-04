"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChevronRight, CreditCard, ShieldCheck, Store, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

const copy = settingsPagesSr.nav;
const hint = settingsPagesSr.navHint;

type Item = { href: string; label: string; hint: string; icon: LucideIcon; danger?: boolean };

const ITEMS: Item[] = [
  { href: "/settings/restoran", label: copy.restoran, hint: hint.restoran, icon: Store },
  { href: "/settings/tim", label: copy.tim, hint: hint.tim, icon: Users },
  { href: "/settings/paket", label: copy.paket, hint: hint.paket, icon: CreditCard },
  { href: "/settings/nalog", label: copy.nalog, hint: hint.nalog, icon: ShieldCheck },
];
const DANGER: Item = { href: "/settings/opasna-zona", label: copy.opasna, hint: hint.opasna, icon: TriangleAlert, danger: true };

/** Podešavanja sub-nav (§9.12): left column ≥1024 px, scrolling chips below. Obaveštenja is not built (D12). */
export function SettingsNav({ showDanger }: { showDanger: boolean }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // Mobile chip row: keep the active tab visible instead of off-screen right.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: active.offsetLeft - nav.offsetLeft - 16 });
  }, [pathname]);
  const link = ({ href, label, hint: sub, icon: Icon, danger }: Item) => {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn("st-nav-link focus-ring", active && "is-active", danger && "is-danger")}
      >
        <span className="st-nav-tile" aria-hidden="true">
          <Icon className="st-nav-ic" />
        </span>
        <span className="st-nav-txt">
          <span className="st-nav-label">{label}</span>
          <span className="st-nav-hint">{sub}</span>
        </span>
        <ChevronRight className="st-nav-chev" aria-hidden="true" />
      </Link>
    );
  };
  return (
    <nav ref={navRef} className="st-nav" aria-label={settingsPagesSr.navAria}>
      {ITEMS.map(link)}
      {showDanger ? (
        <>
          <span className="st-nav-divider" aria-hidden="true" />
          {link(DANGER)}
        </>
      ) : null}
    </nav>
  );
}

/** Title band above the active tab's cards: icon, tab name and its one-line hint. */
export function SettingsSectionHead() {
  const pathname = usePathname();
  const item = [...ITEMS, DANGER].find((i) => pathname === i.href);
  if (!item) return null;
  const Icon = item.icon;
  return (
    <div className={cn("st-head", item.danger && "is-danger")}>
      <span className="st-head-ic" aria-hidden="true"><Icon /></span>
      <div className="min-w-0">
        <p className="st-head-title">{item.label}</p>
        <p className="st-head-hint">{item.hint}</p>
      </div>
    </div>
  );
}
