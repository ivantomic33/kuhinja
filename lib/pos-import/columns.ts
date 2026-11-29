import {
  isAmountHeader,
  isDateHeader,
  isNameHeader,
  isQtyHeader,
} from "@/lib/pos-import/normalize";
import type { PosColumnMapping, PosFormatMode } from "@/lib/pos-import/types";

const FIXED_COLUMNS: PosColumnMapping = {
  name: 0,
  quantity: 1,
  amount: 2,
  date: null,
};

/**
 * Detect name / qty / optional amount (+ date) columns.
 * `columns` mode forces Artikal, Količina, Iznos order.
 */
export function detectColumns(
  headers: string[],
  mode: PosFormatMode = "auto",
): PosColumnMapping | null {
  if (mode === "columns") {
    if (headers.length < 2) return null;
    return {
      name: 0,
      quantity: 1,
      amount: headers.length >= 3 ? 2 : null,
      date: null,
    };
  }

  let name: number | null = null;
  let quantity: number | null = null;
  let amount: number | null = null;
  let date: number | null = null;

  headers.forEach((header, index) => {
    if (name == null && isNameHeader(header)) name = index;
    else if (quantity == null && isQtyHeader(header)) quantity = index;
    else if (amount == null && isAmountHeader(header)) amount = index;
    else if (date == null && isDateHeader(header)) date = index;
  });

  // Fallback: first three columns if headers look empty / generic.
  if (name == null || quantity == null) {
    if (headers.length >= 2 && headers.every((h) => !h.trim() || /^col/i.test(h))) {
      return { ...FIXED_COLUMNS, amount: headers.length >= 3 ? 2 : null };
    }
    // Still try positional fallback when first header looks like a name label missing.
    if (name == null && quantity != null && headers.length >= 1) {
      // pick first non-qty/amount/date column as name
      for (let i = 0; i < headers.length; i++) {
        if (i === quantity || i === amount || i === date) continue;
        name = i;
        break;
      }
    }
  }

  if (name == null || quantity == null) return null;

  return { name, quantity, amount, date };
}
