/**
 * Narudžbenice list view model (§9.8). Pure: amounts and KPI numbers.
 * No ordered unit price is stored, so a draft/sent amount is an estimate
 * from the current ingredient price; a received order uses received prices.
 */
export type PoStatus = "nacrt" | "poslato" | "primljeno";

export type PoItemLite = {
  ingredientId: string | null;
  qtyOrdered: number;
  qtyReceived: number | null;
  unitPriceReceived: number | null;
};

export type PoLite = {
  id: string;
  number: number;
  status: PoStatus;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  supplierName: string | null;
  items: PoItemLite[];
};

export function poAmount(order: PoLite, prices: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const item of order.items) {
    if (order.status === "primljeno" && item.unitPriceReceived != null) {
      total += (item.qtyReceived ?? item.qtyOrdered) * item.unitPriceReceived;
    } else {
      const price = item.ingredientId ? prices.get(item.ingredientId) ?? 0 : 0;
      total += item.qtyOrdered * price;
    }
  }
  return Math.round(total);
}

export function poKpis(
  orders: readonly PoLite[],
  prices: ReadonlyMap<string, number>,
  month: { from: string; to: string },
): { drafts: number; draftAmount: number; awaiting: number; receivedAmount: number } {
  let drafts = 0;
  let draftAmount = 0;
  let awaiting = 0;
  let receivedAmount = 0;
  for (const order of orders) {
    if (order.status === "nacrt") {
      drafts += 1;
      draftAmount += poAmount(order, prices);
    } else if (order.status === "poslato") {
      awaiting += 1;
    } else if (order.receivedAt) {
      const day = belgradeDay(order.receivedAt);
      if (day >= month.from && day <= month.to) receivedAmount += poAmount(order, prices);
    }
  }
  return { drafts, draftAmount, awaiting, receivedAmount };
}

export function asPoStatus(value: unknown): PoStatus {
  return value === "poslato" || value === "primljeno" ? value : "nacrt";
}

/** Status filter from `?status=`; null = Sve. */
export function parseStatusFilter(value: string | undefined | null): PoStatus | null {
  return value === "nacrt" || value === "poslato" || value === "primljeno" ? value : null;
}

export function matchesPoSearch(order: Pick<PoLite, "number" | "supplierName">, query: string): boolean {
  const q = query.trim().toLocaleLowerCase("sr-Latn");
  if (!q) return true;
  const digits = q.replace(/^#/, "");
  return String(order.number).includes(digits) || (order.supplierName ?? "").toLocaleLowerCase("sr-Latn").includes(q);
}

function belgradeDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
