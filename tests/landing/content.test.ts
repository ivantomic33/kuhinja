/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import MarketingPage from "@/app/(marketing)/page";
import { AccountDeletionNotice, queueAccountDeletionNotice } from "@/components/auth/AccountDeletionNotice";
import { LandingContact } from "@/components/marketing/LandingContact";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { LandingHero } from "@/components/marketing/LandingHero";
import { PricingTable, annualSavings } from "@/components/marketing/PricingTable";
import { SocialProof } from "@/components/marketing/SocialProof";
import { LANDING_FAQ_ITEMS } from "@/content/faq";
import { formatDin, LIST_PRICE_RSD } from "@/lib/billing/list-prices";
import { sr } from "@/lib/i18n/sr";

vi.mock("@/components/marketing/Reveal", () => ({
  Reveal: ({ children }: { children: ReactNode }) => children,
}));

vi.mock("@/content/landing-social-proof", () => ({
  landingTestimonials: [],
  partnerLogos: [],
  pilotRestaurantCount: null,
}));

const monthly = { label: "25,00 EUR", amount: "25.00", currency: "EUR" };
const yearly = { label: "240,00 EUR", amount: "240.00", currency: "EUR" };

it("shows a queued account deletion notice once on the login surface", () => {
  const notice = "Nalog je obrisan.";
  const ordinaryVisit = render(createElement(AccountDeletionNotice));
  expect(ordinaryVisit.queryByText(notice)).toBeNull();
  ordinaryVisit.unmount();

  queueAccountDeletionNotice();
  const redirectedVisit = render(createElement(AccountDeletionNotice));
  expect(redirectedVisit.getByRole("status").textContent).toBe(notice);
  redirectedVisit.unmount();

  const reload = render(createElement(AccountDeletionNotice));
  expect(reload.queryByText(notice)).toBeNull();
  reload.unmount();
});

it("requires the demo contact fields and enables them when a recipient is configured", () => {
  const view = render(createElement(LandingContact));
  const form = view.container.querySelector("form")!;
  expect(view.getByRole("button").matches(":disabled")).toBe(true);

  view.rerender(createElement(LandingContact, { email: "demo@example.test" }));
  expect(form.getAttribute("action")).toBe("mailto:demo@example.test");
  expect(form.checkValidity()).toBe(false);
  for (const [label, value] of [["Ime", "Ana"], ["Naziv restorana", "Restoran"], ["Poruka", "Demo"]]) {
    fireEvent.input(view.getByLabelText(label), { target: { value } });
  }
  fireEvent.input(view.getByLabelText("Email"), { target: { value: "nije-email" } });
  expect(form.checkValidity()).toBe(false);
  fireEvent.input(view.getByLabelText("Email"), { target: { value: "ana@example.test" } });
  expect(form.checkValidity()).toBe(true);
  view.unmount();
});

it("matches every landing FAQ answer to the schema and connects the ARIA targets", () => {
  const view = render(createElement(MarketingPage));
  try {
    const faq = view.getAllByRole("region").find((region) => region.getAttribute("aria-labelledby") === "faq-heading");
    expect(faq).toBeDefined();
    const buttons = within(faq!).getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(6);
    expect(buttons.length).toBeLessThanOrEqual(8);
    const schemas = [...view.container.querySelectorAll('script[type="application/ld+json"]')]
      .map((script) => JSON.parse(script.textContent!));
    const faqSchemas = schemas.filter((schema) => schema["@type"] === "FAQPage");
    expect(faqSchemas).toHaveLength(1);

    const items = buttons.map((button) => {
      expect(button.closest("h3")).toBeTruthy();
      expect(button.getAttribute("aria-expanded")).toBe("false");
      const panel = document.getElementById(button.getAttribute("aria-controls")!);
      expect(panel?.getAttribute("role")).toBe("region");
      expect(panel?.getAttribute("aria-labelledby")).toBe(button.id);
      fireEvent.click(button);
      expect(button.getAttribute("aria-expanded")).toBe("true");
      return {
        "@type": "Question",
        name: button.textContent,
        acceptedAnswer: { "@type": "Answer", text: panel!.textContent },
      };
    });
    expect(faqSchemas[0].mainEntity).toEqual(items);

    const first = buttons[0];
    const last = buttons.at(-1)!;
    first.focus();
    for (const [from, key, to] of [
      [first, "ArrowUp", last], [last, "ArrowDown", first],
      [first, "End", last], [last, "Home", first],
    ] as const) {
      fireEvent.keyDown(from, { key });
      expect(document.activeElement).toBe(to);
    }
    expect(last.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(last);
    expect(last.getAttribute("aria-expanded")).toBe("false");
  } finally {
    view.unmount();
  }
});

it("describes the actual recipe screenshot used in the hero", () => {
  const html = renderToStaticMarkup(createElement(LandingHero));
  expect(html).toContain('src="/landing/pileca-supa.webp"');
  expect(html).toContain('alt="Kalkulator za pileću supu sa tabelom sastojaka i troškom od 200 din po porciji"');
  expect(html).not.toContain("Primer obračuna u TreuPlate-u");
  expect(html).not.toContain("Za vlasnike restorana i šefove kuhinje");
});

it("shows a positive annual saving and omits a loss, zero or a different currency", () => {
  expect(annualSavings(monthly, yearly)).toBe(20);
  expect(annualSavings(monthly, { ...yearly, amount: "301.00" })).toBeNull();
  expect(annualSavings(monthly, { ...yearly, amount: "300.00" })).toBeNull();
  expect(annualSavings(monthly, { ...yearly, currency: "RSD" })).toBeNull();
});

it("renders a plan price and checkout destination without a popularity claim", () => {
  const html = renderToStaticMarkup(createElement(PricingTable, {
    plans: [{
      key: "starter",
      name: "Starter",
      features: ["Raspored smena"],
      prices: { monthly, yearly },
      checkoutAvailable: { monthly: true, yearly: true },
    }],
  }));
  expect(html).toContain("25,00 EUR");
  expect(html).toContain("/checkout?plan_key=starter&amp;interval=monthly");
  expect(html).not.toContain("Najpopularnije");
});

it("omits unapproved testimonials and hides the empty section", () => {
  const testimonial = { quote: "Primer svedočenja", attribution: "Test" };
  expect(renderToStaticMarkup(createElement(SocialProof, { testimonials: [testimonial] }))).toBe("");
  expect(renderToStaticMarkup(createElement(SocialProof, {
    testimonials: [{ ...testimonial, approvedAt: "2026-11-24" }],
  }))).toContain(testimonial.quote);
});

it("landing FAQ lists list prices and omits a popularity claim", () => {
  const html = renderToStaticMarkup(createElement(MarketingPage));
  const priceAnswer = LANDING_FAQ_ITEMS.find(
    (item) => item.question === "Koliko košta TreuPlate?",
  )!.answer;
  expect(html).toContain("Koliko košta TreuPlate?");
  expect(html).toContain(priceAnswer);
  expect(priceAnswer).toContain(formatDin(0));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.starter));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.pro));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.team));
  expect(priceAnswer).toContain(formatDin(LIST_PRICE_RSD.business));
  expect(priceAnswer).toContain("10 meseci, a 2 su gratis");
  expect(html).not.toContain("Najpopularnije");
});

it("forbids Najpopularnije on / and uses Izaberi {Plan} guest CTAs", () => {
  const root = process.cwd();
  const landing = [
    readFileSync(resolve(root, "app/(marketing)/page.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/LandingPricing.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/PlanCard.tsx"), "utf8"),
    readFileSync(resolve(root, "components/marketing/LandingHero.tsx"), "utf8"),
  ].join("\n");
  expect(landing).not.toContain("Najpopularnije");

  const html = renderToStaticMarkup(createElement(LandingPricing));
  expect(html).not.toContain("Najpopularnije");
  expect(html.match(/>Pro<\//g)).toHaveLength(1);
  expect(html).toContain("Free plan je besplatan zauvek.");
  expect(html).toContain("Izaberi Starter");
  expect(html).toContain("Izaberi Pro");
  expect(html).toContain("Izaberi Team");
  expect(html).toContain("Izaberi Business");
  expect(html).toContain(formatDin(LIST_PRICE_RSD.starter));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.pro));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.team));
  expect(html).toContain(formatDin(LIST_PRICE_RSD.business));
});
