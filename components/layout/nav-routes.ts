import {
  BookOpen,
  CalendarDays,
  Carrot,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  FileText,
  Armchair,
  Inbox,
  LayoutDashboard,
  Settings2,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  Wheat,
  Upload,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth/permissions";
import { canSeeCosts } from "@/lib/auth/permissions";
import { appShellSr } from "@/lib/i18n/app-shell";
import {
  getEntitlements,
  minPlanFor,
  type EntitlementFlag,
  type PlanId,
} from "@/lib/plan/entitlements";

/**
 * One source of truth for the app menu (sidebar, bottom nav, Još sheet).
 * Mirrors the approved mockup `ROUTES` (core.js). The menu depends on role on
 * every plan (decision 2); plan only adds lock chips.
 */
export const NAV_GROUP_IDS = ["pregled", "kuhinja", "bezbednost", "magacin", "tim", "gosti", "sistem"] as const;
export type NavGroupId = (typeof NAV_GROUP_IDS)[number];

export type NavKey =
  | "tabla"
  | "recepti"
  | "sastojci"
  | "normativi"
  | "alergeni"
  | "haccp"
  | "smena"
  | "raspored"
  | "recenzije"
  | "stolovi"
  | "trebovanje"
  | "narudzbenice"
  | "skladiste"
  | "popis"
  | "otpad"
  | "uvoz"
  | "podesavanja";

export type NavRoute = {
  key: NavKey;
  href: string;
  label: string;
  /** Label for the cook (kuvar) when it differs. */
  cookLabel?: string;
  icon: LucideIcon;
  group: NavGroupId;
  /** Visible to the cook (kuvar). */
  cook: boolean;
  /** Entitlement needed for full use; missing → lock chip with the lowest plan. */
  lockFlag?: EntitlementFlag;
  /** Not launched yet: shown with an "Uskoro" chip and not clickable. */
  soon?: true;
};

const R = appShellSr.routes;

/** Moj nalog / Podešavanja entry for the cook. */
export const MY_ACCOUNT_HREF = "/settings/nalog";

export const NAV_ROUTES: readonly NavRoute[] = [
  { key: "tabla", href: "/dashboard", label: R.tabla, icon: LayoutDashboard, group: "pregled", cook: false },
  { key: "recepti", href: "/recipes", label: R.recepti, icon: BookOpen, group: "kuhinja", cook: true },
  { key: "sastojci", href: "/ingredients", label: R.sastojci, icon: Carrot, group: "kuhinja", cook: false },
  { key: "normativi", href: "/normativi", label: R.normativi, icon: FileText, group: "kuhinja", cook: false, lockFlag: "accountingNorms" },
  { key: "haccp", href: "/haccp", label: R.haccp, icon: ShieldCheck, group: "bezbednost", cook: true, lockFlag: "haccp" },
  { key: "alergeni", href: "/allergens", label: R.alergeni, icon: Wheat, group: "bezbednost", cook: false, lockFlag: "allergens" },
  { key: "trebovanje", href: "/trebovanje", label: R.trebovanje, icon: Inbox, group: "magacin", cook: true },
  { key: "narudzbenice", href: "/purchase-orders", label: R.narudzbenice, icon: Truck, group: "magacin", cook: false, lockFlag: "purchaseOrders" },
  { key: "skladiste", href: "/skladiste", label: R.skladiste, icon: Droplets, group: "magacin", cook: false },
  { key: "popis", href: "/popis", label: R.popis, icon: ClipboardCheck, group: "magacin", cook: false, lockFlag: "stockInventory" },
  { key: "otpad", href: "/otpad", label: R.otpad, icon: Trash2, group: "magacin", cook: false, lockFlag: "wasteLog" },
  { key: "smena", href: "/shift", label: R.smena, icon: ClipboardList, group: "tim", cook: true },
  { key: "raspored", href: "/raspored", label: R.raspored, cookLabel: R.rasporedCook, icon: CalendarDays, group: "tim", cook: true, lockFlag: "scheduling" },
  { key: "recenzije", href: "/recenzije", label: R.recenzije, icon: Star, group: "gosti", cook: false, lockFlag: "reviewAlerts" },
  { key: "stolovi", href: "/stolovi", label: R.stolovi, icon: Armchair, group: "gosti", cook: false, lockFlag: "tableReservations", soon: true },
  { key: "uvoz", href: "/uvoz", label: R.uvoz, icon: Upload, group: "sistem", cook: false },
  { key: "podesavanja", href: "/settings", label: R.podesavanja, cookLabel: R.podesavanjaCook, icon: Settings2, group: "sistem", cook: true },
];

export const BOTTOM_NAV_SEF: readonly NavKey[] = ["tabla", "sastojci", "recepti", "skladiste"];
export const BOTTOM_NAV_COOK: readonly NavKey[] = ["smena", "raspored", "recepti", "trebovanje"];

export function isCookRole(role: Role): boolean {
  return !canSeeCosts(role);
}

/** Href for a route as seen by this role (the cook's settings entry is Moj nalog). */
export function navHref(route: NavRoute, role: Role): string {
  return route.key === "podesavanja" && isCookRole(role) ? MY_ACCOUNT_HREF : route.href;
}

export function navLabel(route: NavRoute, role: Role): string {
  return isCookRole(role) && route.cookLabel ? route.cookLabel : route.label;
}

export function navRoutesForRole(role: Role): NavRoute[] {
  const cook = isCookRole(role);
  return NAV_ROUTES.filter((route) => !cook || route.cook);
}

export function navRoute(key: NavKey): NavRoute {
  return NAV_ROUTES.find((route) => route.key === key)!;
}

/**
 * Lowest plan that unlocks the route, or null when the route is usable.
 * Only šef sees lock chips; the cook view of a route is never plan-locked here.
 */
export function navLockPlan(route: NavRoute, plan: PlanId, role: Role): PlanId | null {
  if (!route.lockFlag || isCookRole(role)) return null;
  if (getEntitlements(plan)[route.lockFlag]) return null;
  return minPlanFor(route.lockFlag);
}

export function bottomNavRoutes(role: Role): NavRoute[] {
  return (isCookRole(role) ? BOTTOM_NAV_COOK : BOTTOM_NAV_SEF).map(navRoute);
}

/** Još sheet (šef only): every šef route not in the bottom nav, grouped. */
export function moreSheetGroups(role: Role): Array<{ group: NavGroupId; routes: NavRoute[] }> {
  if (isCookRole(role)) return [];
  const inBottom = new Set<NavKey>(BOTTOM_NAV_SEF);
  return NAV_GROUP_IDS.map((group) => ({
    group,
    routes: navRoutesForRole(role).filter((route) => route.group === group && !inBottom.has(route.key)),
  })).filter((entry) => entry.routes.length > 0);
}

export function groupedNavRoutes(role: Role): Array<{ group: NavGroupId; routes: NavRoute[] }> {
  const routes = navRoutesForRole(role);
  return NAV_GROUP_IDS.map((group) => ({
    group,
    routes: routes.filter((route) => route.group === group),
  })).filter((entry) => entry.routes.length > 0);
}

export function matchesNavPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Active route key for a pathname (settings sub-routes count as podešavanja). */
export function activeNavKey(pathname: string, role: Role): NavKey | null {
  for (const route of navRoutesForRole(role)) {
    if (matchesNavPath(pathname, route.href) || matchesNavPath(pathname, navHref(route, role))) return route.key;
  }
  // Paket i naplata lives under Podešavanja; /premium pages are reached from there.
  if (matchesNavPath(pathname, "/premium")) return "podesavanja";
  if (matchesNavPath(pathname, "/scaler")) return "recepti";
  return null;
}

export function formatBadge(count: number | null | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
