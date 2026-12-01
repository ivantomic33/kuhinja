/** @vitest-environment jsdom */
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ManageSubscription } from "@/components/billing/ManageSubscription";
import type { BillingCatalog } from "@/lib/billing/catalog";
import BillingPage from "@/app/(app)/settings/paket/page";

const { fetch, changeBillingPlan, invalidateQueries, refresh, getPlanDetails, loadBillingSummary } = vi.hoisted(() => ({
  fetch: vi.fn(), changeBillingPlan: vi.fn(), invalidateQueries: vi.fn(), refresh: vi.fn(), getPlanDetails: vi.fn(),
  loadBillingSummary: vi.fn(),
}));
vi.mock("@/lib/billing/summary-server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/billing/summary-server")>()),
  loadBillingSummary,
}));
vi.mock("@/lib/billing/invoke", () => ({ changeBillingPlan, openCustomerPortal: vi.fn() }));
vi.mock("@/lib/hooks/useEntitlements", () => ({ useEntitlements: () => ({}), ENTITLEMENTS_QUERY_KEY: [] }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/supabase/plan-server", () => ({ getPlanDetails }));
vi.mock("@/lib/workspace/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspace/server")>()),
  requirePageRole: async () => null,
}));

const monthly = { label: "20,00 EUR", amount: "20", currency: "EUR" };
const catalog: BillingCatalog = {
  starter: { monthly: null, yearly: null },
  pro: { monthly, yearly: { label: "190,00 EUR", amount: "190", currency: "EUR" } },
  team: { monthly: null, yearly: null },
  business: { monthly, yearly: null },
};

function renderManage() {
  vi.stubGlobal("fetch", fetch);
  return render(createElement(ManageSubscription, {
    plan: "pro", trialing: false, cancelAtPeriodEnd: false,
    periodEnd: "2026-12-25T12:00:00Z", catalog,
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("shows receipts and payment methods separately from changing the package", () => {
  renderManage();
  expect(screen.getByRole("heading", { name: "Računi i kartica" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Otvori Paddle portal" })).toBeTruthy();
  expect(screen.getByRole("radio", { name: /Godišnje.*190,00 EUR/ })).toBeTruthy();
  expect((screen.getByRole("option", { name: "Team" }) as HTMLOptionElement).disabled).toBe(true);
});

it.each([true, false])("shows the portal on Free only when there is a billing account: %s", async (hasCustomer) => {
  const details = { plan: "free", paddleCustomerId: hasCustomer ? "ctm_previous" : null };
  getPlanDetails.mockResolvedValue(details);
  loadBillingSummary.mockResolvedValue({
    details, plan: "free", paid: false, canManage: true, renewalIso: null, priceLabel: null, usage: [],
  });
  render(await BillingPage());
  expect(screen.getByRole("heading", { name: /Free/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Pogledaj pakete" })).toBeTruthy();
  expect(Boolean(screen.queryByRole("button", { name: "Otvori Paddle portal" }))).toBe(hasCustomer);
});

it("does not schedule cancellation until the user confirms", async () => {
  fetch.mockResolvedValue({ ok: true, json: async () => ({
    cancelAtPeriodEnd: true, periodEnd: "2026-12-25T12:00:00Z",
  }) });
  renderManage();
  fireEvent.click(screen.getByRole("button", { name: "Otkaži na kraju perioda" }));
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Zakaži otkazivanje" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Potvrdi otkazivanje" }));
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/billing/cancellation", expect.objectContaining({
    body: JSON.stringify({ cancelAtPeriodEnd: true }),
  }));
  expect(await screen.findByRole("button", { name: "Poništi otkazivanje" })).toBeTruthy();
});
