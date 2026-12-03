/** Admin roles (DB keys, §18 Q1 default) and what each may open. Server and client safe. */
export const ADMIN_ROLES = ["owner", "support", "reader"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_ROLE_LABEL: Record<AdminRole, string> = {
  owner: "Vlasnik",
  support: "Podrška",
  reader: "Čitalac",
};

const RANK: Record<AdminRole, number> = { reader: 1, support: 2, owner: 3 };

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function roleAtLeast(role: AdminRole | null | undefined, min: AdminRole): boolean {
  return Boolean(role) && RANK[role as AdminRole] >= RANK[min];
}

export type AdminPageKey =
  | "pregled"
  | "statistika"
  | "sistem"
  | "korisnici"
  | "paketi"
  | "pristup"
  | "odrzavanje"
  | "obavestenja"
  | "tiketi"
  | "dnevnik"
  | "admini"
  | "kampanje";

/** Minimum role per page (§3.1 / §4). */
export const ADMIN_PAGE_MIN_ROLE: Record<AdminPageKey, AdminRole> = {
  pregled: "reader",
  statistika: "reader",
  sistem: "reader",
  korisnici: "support",
  paketi: "reader",
  pristup: "owner",
  odrzavanje: "owner",
  obavestenja: "owner",
  tiketi: "support",
  dnevnik: "support",
  admini: "owner",
  kampanje: "owner",
};

export const ADMIN_NAV: { key: AdminPageKey; href: string; label: string; short: string; icon: "dash" | "chart" | "pulse" | "users" | "card" | "shield" | "wrench" | "bell" | "mail" | "file" | "crown" }[] = [
  { key: "pregled", href: "/admin", label: "Pregled", short: "Pregled", icon: "dash" },
  { key: "statistika", href: "/admin/statistika", label: "Statistika", short: "Statistika", icon: "chart" },
  { key: "sistem", href: "/admin/sistem", label: "Zdravlje sistema", short: "Sistem", icon: "pulse" },
  { key: "korisnici", href: "/admin/korisnici", label: "Korisnici i lokali", short: "Korisnici", icon: "users" },
  { key: "paketi", href: "/admin/paketi", label: "Paketi i naplata", short: "Paketi", icon: "card" },
  { key: "pristup", href: "/admin/pristup", label: "Pristup", short: "Pristup", icon: "shield" },
  { key: "odrzavanje", href: "/admin/odrzavanje", label: "Održavanje", short: "Održavanje", icon: "wrench" },
  { key: "obavestenja", href: "/admin/obavestenja", label: "Obaveštenja", short: "Obaveštenja", icon: "bell" },
  { key: "tiketi", href: "/admin/tiketi", label: "Tiketi", short: "Tiketi", icon: "mail" },
  { key: "dnevnik", href: "/admin/dnevnik", label: "Dnevnik akcija", short: "Dnevnik", icon: "file" },
  { key: "kampanje", href: "/admin/kampanje", label: "Email kampanje", short: "Kampanje", icon: "mail" },
  { key: "admini", href: "/admin/admini", label: "Admini i uloge", short: "Admini", icon: "crown" },
];

/** Mobile tab bar order (§3.2); the rest goes to the “Još” sheet. */
export const ADMIN_MOBILE_TABS: AdminPageKey[] = ["pregled", "korisnici", "pristup", "dnevnik"];

export function canOpenAdminPage(role: AdminRole | null | undefined, page: AdminPageKey): boolean {
  return roleAtLeast(role, ADMIN_PAGE_MIN_ROLE[page]);
}

export function adminNavFor(role: AdminRole) {
  return ADMIN_NAV.filter((item) => canOpenAdminPage(role, item.key));
}

export function mobileNavFor(role: AdminRole) {
  const nav = adminNavFor(role);
  const tabs = nav.filter((item) => ADMIN_MOBILE_TABS.includes(item.key));
  const more = nav.filter((item) => !ADMIN_MOBILE_TABS.includes(item.key));
  return { tabs, more };
}

/** “„{Stranica}“ vidi samo {Vlasnik | Vlasnik i Podrška}.” */
export function deniedAudience(page: AdminPageKey): string {
  return ADMIN_PAGE_MIN_ROLE[page] === "owner" ? "Vlasnik" : "Vlasnik i Podrška";
}
