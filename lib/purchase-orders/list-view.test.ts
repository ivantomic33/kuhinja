import { describe, expect, it } from "vitest";
import { matchesPoSearch, parseStatusFilter, poAmount, poKpis, type PoLite } from "./list-view";

const prices = new Map([["i1", 100], ["i2", 50]]);
const order = (over: Partial<PoLite>): PoLite => ({
  id: "o", number: 7, status: "nacrt", createdAt: "2026-12-01T08:00:00Z", sentAt: null, receivedAt: null,
  supplierName: "Mesara Kod Žike",
  items: [
    { ingredientId: "i1", qtyOrdered: 2, qtyReceived: null, unitPriceReceived: null },
    { ingredientId: "i2", qtyOrdered: 3, qtyReceived: null, unitPriceReceived: null },
  ],
  ...over,
});

describe("Narudžbenice view model (§9.8)", () => {
  it("estimates drafts from current prices and uses received prices once received", () => {
    expect(poAmount(order({}), prices)).toBe(350);
    const received = order({
      status: "primljeno",
      items: [{ ingredientId: "i1", qtyOrdered: 2, qtyReceived: 1.5, unitPriceReceived: 120 }],
    });
    expect(poAmount(received, prices)).toBe(180);
  });

  it("builds the 3 KPIs (no Odstupanje, D15)", () => {
    const kpis = poKpis(
      [
        order({}),
        order({ id: "b", status: "poslato" }),
        order({ id: "c", status: "primljeno", receivedAt: "2026-12-02T10:00:00Z" }),
        order({ id: "d", status: "primljeno", receivedAt: "2026-11-20T10:00:00Z" }),
      ],
      prices,
      { from: "2026-12-01", to: "2026-12-31" },
    );
    expect(kpis).toEqual({ drafts: 1, draftAmount: 350, awaiting: 1, receivedAmount: 350 });
  });

  it("parses the status filter and searches by supplier or number", () => {
    expect(parseStatusFilter("poslato")).toBe("poslato");
    expect(parseStatusFilter("x")).toBeNull();
    expect(matchesPoSearch({ number: 17, supplierName: "Mesara" }, "#17")).toBe(true);
    expect(matchesPoSearch({ number: 17, supplierName: "Mesara" }, "mes")).toBe(true);
    expect(matchesPoSearch({ number: 17, supplierName: "Mesara" }, "pekara")).toBe(false);
  });
});
