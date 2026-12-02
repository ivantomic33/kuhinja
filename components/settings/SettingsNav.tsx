"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, CreditCard, ShieldCheck, Store, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

const copy = settingsPagesSr.nav;
const hint = settingsPagesSr.navHint;

/** Podešavanja sub-nav (§9.12): left column ≥1024 px, scrolling chips below. Obaveštenja is not built (D12). */
export function SettingsNav({ showDanger }: { showDanger: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/settings/restoran", label: copy.restoran, hint: hint.restoran, icon: Store },
    { href: "/settings/tim", label: copy.tim, hint: hint.tim, icon: Users },
    { href: "/settings/paket", label: copy.paket, hint: hint.paket, icon: CreditCard },
    { href: "/settings/nalog", label: copy.nalog, hint: hint.nalog, icon: ShieldCheck },
  ];
  const link = (href: string, label: string, sub: string, Icon: LucideIcon, danger = false) => {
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
    <nav className="st-nav" aria-label={settingsPagesSr.navAria}>
      {items.map((item) => link(item.href, item.label, item.hint, item.icon))}
      {showDanger ? (
        <>
          <span className="st-nav-divider" aria-hidden="true" />
          {link("/settings/opasna-zona", copy.opasna, hint.opasna, TriangleAlert, true)}
        </>
      ) : null}
    </nav>
  );
}
