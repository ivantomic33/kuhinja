import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BottomNav } from "@/components/layout/BottomNav";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { SidebarNav, venueSubline } from "@/components/layout/SidebarNav";
import {
  activeNavKey,
  bottomNavRoutes,
  formatBadge,
  moreSheetGroups,
  navLockPlan,
  navRoute,
  navRoutesForRole,
} from "@/components/layout/nav-routes";
import type { ShellContext } from "@/components/layout/shell-types";
import { initialsFrom } from "@/components/layout/shell-types";
import type { Role } from "@/lib/auth/permissions";

const state = vi.hoisted(() => ({ pathname: "/dashboard", moreOpen: false }));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useState: (initial: boolean) => react.useState(initial || state.moreOpen) };
});
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@/components/pwa/OfflineIndicator", () => ({ OfflineIndicator: () => null }));
vi.mock("@/components/ui/BottomSheet", () => ({
  BottomSheet: ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
    open ? createElement("div", { role: "dialog", "aria-label": title }, children) : null,
}));

const shell = (overrides: Partial<ShellContext> = {}): ShellContext => ({
  role: "owner",
  plan: "pro",
  venueName: "Lokal A",
  venueCount: 1,
  trebovanjeCount: null,
  displayName: "Ana Anić",
  roleLabel: "Vlasnik",
  initials: "AA",
  isAdmin: false,
  ...overrides,
});

const hrefs = (html: string) => html.match(/href="[^"]+"/g)?.map((href) => href.slice(6, -1)) ?? [];
const activeHref = (html: string) =>
  html.match(/<a\b[^>]*aria-current="page"[^>]*>/g)?.map((tag) => tag.match(/href="([^"]+)"/)?.[1]) ?? [];
const group = (html: string, label: string) =>
  html.match(new RegExp(`role="group" aria-label="${label}"[^>]*>(.*?)<\\/div>`))?.[1] ?? "";

beforeEach(() => {
  state.pathname = "/dashboard";
  state.moreOpen = false;
});

describe("nav route table", () => {
  it("shows every route to šef roles and only the allow-list to the cook", () => {
    for (const role of ["chef", "manager", "owner"] as Role[]) {
      expect(navRoutesForRole(role)).toHaveLength(12);
    }
    expect(navRoutesForRole("cook").map((route) => route.key)).toEqual([
      "recepti", "smena", "raspored", "trebovanje", "podesavanja",
    ]);
  });

  it("uses the mockup bottom tabs per role", () => {
    expect(bottomNavRoutes("chef").map((r) => r.href)).toEqual(["/dashboard", "/recipes", "/shift", "/skladiste"]);
    expect(bottomNavRoutes("cook").map((r) => r.href)).toEqual(["/shift", "/raspored", "/recipes", "/trebovanje"]);
  });

  it("puts every remaining šef route in the Još sheet, grouped", () => {
    expect(moreSheetGroups("owner").map(({ group, routes }) => [group, routes.map((r) => r.key)])).toEqual([
      ["kuhinja", ["sastojci", "normativi"]],
      ["ljudi", ["raspored"]],
      ["magacin", ["trebovanje", "narudzbenice", "uvoz"]],
      ["nalog", ["premium", "podesavanja"]],
    ]);
    expect(moreSheetGroups("cook")).toEqual([]);
  });

  it("derives lock chips from entitlements (šef only)", () => {
    expect(navLockPlan(navRoute("normativi"), "free", "owner")).toBe("pro");
    expect(navLockPlan(navRoute("narudzbenice"), "starter", "chef")).toBe("pro");
    expect(navLockPlan(navRoute("raspored"), "free", "owner")).toBe("starter");
    expect(navLockPlan(navRoute("raspored"), "starter", "owner")).toBeNull();
    expect(navLockPlan(navRoute("normativi"), "pro", "owner")).toBeNull();
    expect(navLockPlan(navRoute("raspored"), "free", "cook")).toBeNull();
  });

  it.each([
    ["/recipes/123", "owner", "recepti"],
    ["/scaler/123", "owner", "recepti"],
    ["/settings/paket", "owner", "podesavanja"],
    ["/settings/nalog", "cook", "podesavanja"],
    ["/premium", "owner", "premium"],
    ["/shift/123", "cook", "smena"],
    ["/recipes-old/123", "owner", null],
  ] as const)("marks the active key at %s for %s", (pathname, role, key) => {
    expect(activeNavKey(pathname, role)).toBe(key);
  });

  it("caps the Trebovanje badge at 99+ and hides zero", () => {
    expect(formatBadge(0)).toBeNull();
    expect(formatBadge(null)).toBeNull();
    expect(formatBadge(7)).toBe("7");
    expect(formatBadge(140)).toBe("99+");
  });

  it("builds initials and the venue sub-line without a switcher (D21)", () => {
    expect(initialsFrom("Ana Anić")).toBe("AA");
    expect(initialsFrom("kuvar@example.com")).toBe("K");
    expect(venueSubline({ role: "cook", plan: "business", venueCount: 3 })).toBe("Tvoj lokal");
    expect(venueSubline({ role: "owner", plan: "business", venueCount: 3 })).toBe("3 lokala");
    expect(venueSubline({ role: "owner", plan: "pro", venueCount: 1 })).toBe("Paket Pro");
  });
});

describe("sidebar", () => {
  it("renders the four mockup groups for šef", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { shell: shell() }));
    expect(hrefs(group(html, "Kuhinja"))).toEqual(["/dashboard", "/recipes", "/ingredients", "/normativi"]);
    expect(hrefs(group(html, "Ljudi"))).toEqual(["/shift", "/raspored"]);
    expect(hrefs(group(html, "Magacin"))).toEqual(["/trebovanje", "/purchase-orders", "/skladiste", "/uvoz"]);
    expect(hrefs(group(html, "Nalog"))).toEqual(["/premium/ponuda", "/settings"]);
    expect(html).toContain("Lokal A");
    expect(html).toContain("Vlasnik");
    expect(html).not.toContain("/admin");
    expect(html).not.toContain("Zaključano");
  });

  it("renders the cook menu with Moje smene and Moj nalog only", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { shell: shell({ role: "cook", roleLabel: "Kuvar", plan: "free" }) }));
    const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)?.[1] ?? "";
    expect(hrefs(nav)).toEqual(["/recipes", "/shift", "/raspored", "/trebovanje", "/settings/nalog"]);
    expect(nav).toContain("Moje smene");
    expect(nav).toContain("Moj nalog");
    expect(nav).not.toContain("Zaključano");
    expect(html).toContain("Tvoj lokal");
  });

  it("shows neutral lock chips with an accessible label on Free", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { shell: shell({ plan: "free" }) }));
    expect(html).toContain('aria-label="Zaključano, dostupno od Pro"');
    expect(html).toContain('aria-label="Zaključano, dostupno od Starter"');
  });

  it("shows the Trebovanje badge and the admin link when provided", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { shell: shell({ trebovanjeCount: 120, isAdmin: true }) }));
    expect(html).toContain("99+");
    expect(html).toContain('href="/admin"');
  });

  it("links to support with the unread Support message count on desktop and mobile", () => {
    for (const nav of [SidebarNav, MobileTopBar]) {
      const html = renderToStaticMarkup(createElement(nav, { shell: shell(), supportUnread: 1 }));
      expect(html).toContain('href="/podrska"');
      expect(html).toContain('aria-label="1 nepročitana poruka od Support"');
      expect(html).toMatch(/<span class="tp-count[^"]*"[^>]*>1<\/span>/);
    }
  });

  it.each([
    ["/recipes/123", ["/recipes"]],
    ["/settings/paket", ["/settings"]],
    ["/scaler/123", ["/recipes"]],
    ["/skladiste", ["/skladiste"]],
    ["/premium", ["/premium/ponuda"]],
    ["/recipes-old/123", []],
  ])("marks one active link at %s", (pathname, expected) => {
    state.pathname = pathname;
    expect(activeHref(renderToStaticMarkup(createElement(SidebarNav, { shell: shell() })))).toEqual(expected);
  });
});

describe("mobile", () => {
  it("renders the šef tabs, the Još sheet with Moj nalog, and no sign-out row", () => {
    state.moreOpen = true;
    const html = renderToStaticMarkup(createElement(BottomNav, { shell: shell({ plan: "free" }) }));
    const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)?.[1] ?? "";
    expect(hrefs(nav)).toEqual(["/dashboard", "/recipes", "/shift", "/skladiste"]);
    expect(nav).toContain(">Još<");
    const dialog = html.match(/role="dialog" aria-label="Još"[^>]*>(.*)$/)?.[1] ?? "";
    for (const href of ["/ingredients", "/normativi", "/raspored", "/trebovanje", "/purchase-orders", "/uvoz", "/premium/ponuda", "/settings", "/settings/nalog"]) {
      expect(dialog).toContain(`href="${href}"`);
    }
    expect(dialog).toContain("Zaključano, dostupno od Pro");
    expect(html).not.toMatch(/Odjavi/);
  });

  it("renders the cook tabs without Još", () => {
    state.pathname = "/raspored";
    const html = renderToStaticMarkup(createElement(BottomNav, { shell: shell({ role: "cook" }) }));
    expect(hrefs(html)).toEqual(["/shift", "/raspored", "/recipes", "/trebovanje"]);
    expect(html).toContain("Moje smene");
    expect(html).not.toContain(">Još<");
    expect(activeHref(html)).toEqual(["/raspored"]);
  });

  it("marks Još current on a route that lives in the sheet", () => {
    state.pathname = "/purchase-orders/1";
    const html = renderToStaticMarkup(createElement(BottomNav, { shell: shell() }));
    expect(html).toMatch(/<button[^>]*aria-current="page"[^>]*>.*?>Još<\/span><\/button>/);
  });

  it("renders the top bar with the venue pill and the Moj nalog avatar", () => {
    const html = renderToStaticMarkup(createElement(MobileTopBar, { shell: shell() }));
    expect(html).toContain("Lokal A");
    expect(html).toMatch(/href="\/settings\/nalog"[^>]*aria-label="Moj nalog"|aria-label="Moj nalog"[^>]*href="\/settings\/nalog"/);
  });
});
