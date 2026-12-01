"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminIcon, AdminLogo } from "@/components/admin/AdminIcon";
import type { AdminPageKey } from "@/lib/admin/roles";
import { sr } from "@/lib/i18n/sr";

type NavItem = { key: AdminPageKey; href: string; label: string; short: string; icon: "dash" | "users" | "card" | "shield" | "wrench" | "bell" | "file" | "crown" };

function isCurrent(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Sidebar (desktop) — items are already filtered by role on the server. */
export function AdminSideNav({
  items,
  flags,
  roleLabel,
  name,
  email,
  initials,
}: {
  items: NavItem[];
  flags: Partial<Record<AdminPageKey, boolean>>;
  roleLabel: string;
  name: string;
  email: string | null;
  initials: string;
}) {
  const pathname = usePathname() ?? "/admin";
  return (
    <aside className="side" aria-label={sr.admin.chrome.nav}>
      <Link className="logo" href="/admin">
        <AdminLogo />
      </Link>
      <p className="adm-sub">{sr.admin.chrome.panelLabel}</p>
      {items.map((item) => (
        <Link key={item.key} className="it" href={item.href} aria-current={isCurrent(pathname, item.href) ? "page" : undefined}>
          <AdminIcon name={item.icon} className="ico-5" />
          <span>{item.label}</span>
          {flags[item.key] ? <span className="dot-r" title={sr.admin.chrome.abnormalDot} /> : null}
        </Link>
      ))}
      <div className="foot">
        <div className="plan-box">
          {sr.admin.chrome.role}
          <span style={{ color: "var(--adm-ink)", fontWeight: 700 }}>{roleLabel}</span>
        </div>
        <div className="acct">
          <span className="avatar" style={{ background: "var(--adm-soft)", color: "var(--adm-ink)" }}>
            {initials}
          </span>
          <span>
            <b>{name}</b>
            {email ? <small>{email}</small> : null}
          </span>
        </div>
      </div>
    </aside>
  );
}

/** Bottom tab bar + “Još” sheet (mobile, shot 53). */
export function AdminBottomNav({
  tabs,
  more,
  flags,
}: {
  tabs: NavItem[];
  more: NavItem[];
  flags: Partial<Record<AdminPageKey, boolean>>;
}) {
  const pathname = usePathname() ?? "/admin";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const moreCurrent = more.some((item) => isCurrent(pathname, item.href));
  const moreFlag = more.some((item) => flags[item.key]);
  return (
    <>
      <nav className="bnav" aria-label={sr.admin.chrome.nav}>
        {tabs.map((item) => (
          <Link key={item.key} href={item.href} aria-current={isCurrent(pathname, item.href) && !open ? "page" : undefined}>
            <AdminIcon name={item.icon} />
            {flags[item.key] ? <span className="rd" /> : null}
            {item.short}
          </Link>
        ))}
        {more.length ? (
          <a
            href="#"
            role="button"
            aria-expanded={open}
            aria-current={open || moreCurrent ? "page" : undefined}
            onClick={(event) => {
              event.preventDefault();
              setOpen((v) => !v);
            }}
          >
            <AdminIcon name="menu" />
            {moreFlag ? <span className="rd" /> : null}
            {sr.admin.chrome.more}
          </a>
        ) : null}
      </nav>
      {more.length ? (
        <div className="sheet" data-open={open ? "" : undefined}>
          {more.map((item) => (
            <Link key={item.key} href={item.href}>
              <AdminIcon name={item.icon} className="ico-5" />
              {item.label}
            </Link>
          ))}
        </div>
      ) : null}
    </>
  );
}
