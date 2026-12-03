/** Supplier price input and comparison helpers (no I/O, safe to unit test). */
import { z } from "zod";

/** Positive money, 2 decimal places (same rule as purchase-order prices). */
const priceSchema = z
  .number()
  .finite()
  .positive()
  .max(9_999_999_999.99)
  .refine((value) => Math.round(value * 100) / 100 === value, {
    message: "Cena može imati najviše dve decimale.",
  });

export const supplierPriceSchema = z
  .object({
    workspaceId: z.string().uuid(),
    ingredientId: z.string().uuid(),
    supplierId: z.string().uuid(),
    price: priceSchema,
    validFrom: z.iso.date(),
  })
  .strict();

export type SupplierPriceInput = z.infer<typeof supplierPriceSchema>;

export type SupplierQuote = {
  supplier_id: string;
  supplier_name: string;
  price: number;
  valid_from: string;
};

export type RankedQuote = SupplierQuote & {
  /** Difference to the cheapest quote in RSD (0 for the cheapest). */
  overCheapest: number;
  /** Difference to the cheapest quote in percent, rounded to one decimal. */
  overCheapestPercent: number;
  cheapest: boolean;
};

/** Sorts quotes cheapest first (ties by supplier name) and adds the gap to the cheapest one. */
export function rankSupplierQuotes(quotes: readonly SupplierQuote[]): RankedQuote[] {
  const sorted = quotes
    .map((quote) => ({ ...quote, price: Number(quote.price) }))
    .filter((quote) => Number.isFinite(quote.price) && quote.price > 0)
    .sort((a, b) => a.price - b.price || a.supplier_name.localeCompare(b.supplier_name, "sr"));
  const min = sorted[0]?.price ?? 0;
  return sorted.map((quote) => {
    const overCheapest = Math.round((quote.price - min) * 100) / 100;
    return {
      ...quote,
      overCheapest,
      overCheapestPercent: min > 0 ? Math.round((overCheapest / min) * 1000) / 10 : 0,
      cheapest: quote.price === min,
    };
  });
}
