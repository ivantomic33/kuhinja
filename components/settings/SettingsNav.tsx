"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, ShieldCheck, Store, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

const copy = settingsPagesSr.nav;

/** Podešavanja sub-nav (§9.12): left column ≥1024 px, scrolling chips below. Obaveštenja is not built (D12). */
export function SettingsNav({ showDanger }: { showDanger: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/settings/restoran", label: copy.restoran, icon: Store },
    { href: "/settings/tim", label: copy.tim, icon: Users },
    { href: "/settings/paket", label: copy.paket, icon: CreditCard },
    { href: "/settings/nalog", label: copy.nalog, icon: ShieldCheck },
  ];
  const link = (href: string, label: string, Icon: LucideIcon, danger = false) => {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn("st-nav-link focus-ring", active && "is-active", danger && "is-danger")}
      >
        <Icon className="st-nav-ic" aria-hidden="true" />
        {label}
      </Link>
    );
  };
  return (
    <nav className="st-nav" aria-label={settingsPagesSr.navAria}>
      {items.map((item) => link(item.href, item.label, item.icon))}
      {showDanger ? (
        <>
          <span className="st-nav-divider" aria-hidden="true" />
          {link("/settings/opasna-zona", copy.opasna, TriangleAlert, true)}
        </>
      ) : null}
    </nav>
  );
}
