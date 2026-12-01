import { describe, expect, it } from "vitest";
import { formatDin, formatDinLabel, formatDinPortion, formatMoney } from "./format";
import { formatDin as billingFormatDin } from "@/lib/billing/list-prices";

describe("formatDin", () => {
  it("shows whole dinars with a dot as the thousands separator", () => {
    expect(formatDin(0)).toBe("0");
    expect(formatDin(890)).toBe("890");
    expect(formatDin(1990)).toBe("1.990");
    expect(formatDin(131290)).toBe("131.290");
    expect(formatDin(1234567.89)).toBe("1.234.568");
    expect(formatDin(889.5)).toBe("890");
    expect(formatDin(-1990)).toBe("-1.990");
  });

  it("keeps minimal decimals only when rounding would show 0 for a non-zero amount", () => {
    expect(formatDin(0.35)).toBe("0,35");
    expect(formatDin(0.4)).toBe("0,4");
    expect(formatDin(0.004)).toBe("0,004");
    expect(formatDin(-0.2)).toBe("-0,2");
    expect(formatDin(0.00001)).toBe("0");
  });

  it("treats non-finite input as 0", () => {
    expect(formatDin(Number.NaN)).toBe("0");
    expect(formatDin(Number.POSITIVE_INFINITY)).toBe("0");
  });

  it("is the single helper behind labels, formatMoney and billing prices", () => {
    expect(formatDinLabel(890)).toBe("890 din");
    expect(formatDinLabel(1990)).toBe("1.990 din");
    expect(formatMoney(890)).toBe("890");
    expect(formatMoney(1990.4)).toBe("1.990");
    expect(billingFormatDin(1990)).toBe("1.990");
  });
});

describe("formatDinPortion (Recepti portion cost only)", () => {
  it("always shows 2 decimals with dot grouping", () => {
    expect(formatDinPortion(27.5)).toBe("27,50");
    expect(formatDinPortion(363.666)).toBe("363,67");
    expect(formatDinPortion(1234.5)).toBe("1.234,50");
    expect(formatDinPortion(0)).toBe("0,00");
    expect(formatDinPortion(0.004)).toBe("0,00");
    expect(formatDinPortion(-2.5)).toBe("-2,50");
    expect(formatDinPortion(Number.NaN)).toBe("0,00");
  });
});

describe("TableMoney (Recepti, Sastojci, Raspored tables)", () => {
  it("renders 890 din / 1.990 din without decimals", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { TableMoney } = await import("@/components/ui/TableMoney");
    const text = (value: number, unit?: string) =>
      renderToStaticMarkup(createElement(TableMoney, { value, unit })).replace(/<[^>]+>/g, "");
    expect(text(890)).toBe("890 din");
    expect(text(1990)).toBe("1.990 din");
    expect(text(0.35, "g")).toBe("0,35 din/g");
    const portion = renderToStaticMarkup(createElement(TableMoney, { value: 27.5, portion: true })).replace(/<[^>]+>/g, "");
    expect(portion).toBe("27,50 din");
  });
});
