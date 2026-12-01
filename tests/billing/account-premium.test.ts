/** @vitest-environment jsdom */
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { BillingSummary } from "@/lib/billing/summary-server";

vi.mock("@/lib/billing/invoke", () => ({ openCustomerPortal: vi.fn() }));

import { AccountPremium, recommendedPlan } from "@/components/billing/AccountPremium";

afterEach(cleanup);

function summary(over: Partial<BillingSummary>): BillingSummary {
  return {
    details: { plan: "free", planExpiresAt: null, paddleCustomerId: null, entitlements: {} as never },
    plan: "free",
    paid: false,
    canManage: true,
    renewalIso: null,
    priceLabel: null,
    usage: [],
    ...over,
  };
}

it("recommends Pro for Free/Starter, then the next plan up", () => {
  expect(recommendedPlan("free")).toBe("pro");
  expect(recommendedPlan("starter")).toBe("pro");
  expect(recommendedPlan("pro")).toBe("team");
  expect(recommendedPlan("team")).toBe("business");
  expect(recommendedPlan("business")).toBeNull();
});

it("Free: trial on Pro, checkout links, no yearly toggle without Paddle yearly prices (D20)", () => {
  render(createElement(AccountPremium, { summary: summary({}), hasYearly: false }));
  expect(screen.getByRole("heading", { level: 1, name: "Premium" })).toBeTruthy();
  expect(screen.getByText("Besplatno zauvek, nadogradi kad ti zatreba")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Trenutni paket" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Probaj Pro 14 dana" }).getAttribute("href")).toBe("/checkout?plan_key=pro&interval=monthly");
  expect(screen.getByRole("link", { name: "Pređi na Team" }).getAttribute("href")).toBe("/checkout?plan_key=team&interval=monthly");
  expect(screen.queryByRole("button", { name: /Godišnje/ })).toBeNull();
  expect(screen.getByRole("rowheader", { name: "Zaposleni vide svoje smene i traže zamene" })).toBeTruthy();
});

it("yearly toggle switches to ×10 prices and yearly checkout", () => {
  render(createElement(AccountPremium, { summary: summary({}), hasYearly: true }));
  fireEvent.click(screen.getByRole("button", { name: "Godišnje · 2 meseca gratis" }));
  expect(screen.getByRole("link", { name: "Pređi na Starter" }).getAttribute("href")).toBe("/checkout?plan_key=starter&interval=yearly");
  expect(screen.getAllByText("din godišnje").length).toBe(4);
});

it("paid plan: upgrade/downgrade go to plan management; chef gets disabled buttons", () => {
  const paid = summary({ plan: "pro", paid: true, priceLabel: "1.990", renewalIso: "2026-12-25T12:00:00Z",
    details: { plan: "pro", planExpiresAt: null, billingStatus: "active", paddleCustomerId: "ctm_1", entitlements: {} as never } });
  const { unmount } = render(createElement(AccountPremium, { summary: paid, hasYearly: false }));
  expect(screen.getByText("Tvoj paket: Pro · obnova 25.12.2026.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Pređi na Team" }).getAttribute("href")).toBe("/premium/upravljanje");
  expect(screen.getByRole("link", { name: "Promeni na Starter" }).getAttribute("href")).toBe("/premium/upravljanje");
  unmount();
  render(createElement(AccountPremium, { summary: { ...paid, canManage: false }, hasYearly: false }));
  expect(screen.queryByRole("link", { name: "Pređi na Team" })).toBeNull();
  expect((screen.getByRole("button", { name: "Pređi na Team" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("Paket menja menadžer ili vlasnik restorana.")).toBeTruthy();
});
