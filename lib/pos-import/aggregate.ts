import { parsePosNumber } from "@/lib/pos-import/numbers";
import { coerceCellDate } from "@/lib/pos-import/date";
import type {
  PosColumnMapping,
  PosImportRow,
  PosImportTotals,
  PosRawTable,
} from "@/lib/pos-import/types";

export type AggregateResult = {
  rows: PosImportRow[];
  totals: PosImportTotals;
  detectedSaleDate: string | null;
};

type Acc = {
  name: string;
  quantity: number;
  amount: number | null;
  hasAmount: boolean;
  sourceRows: number;
};

/**
 * Map raw table → aggregated rows by article name.
 * Skips blank names and quantity ≤ 0.
 */
export function aggregatePosTable(
  table: PosRawTable,
  mapping: PosColumnMapping,
): AggregateResult {
  const byKey = new Map<string, Acc>();
  let skippedRows = 0;
  const dateVotes = new Map<string, number>();

  for (const record of table.records) {
    const name = (record[mapping.name] ?? "").trim();
    const qtyRaw = record[mapping.quantity] ?? "";
    const qty = parsePosNumber(qtyRaw);

    if (!name || qty == null || qty <= 0) {
      skippedRows += 1;
      continue;
    }

    let amount: number | null = null;
    let hasAmount = false;
    if (mapping.amount != null) {
      const parsed = parsePosNumber(record[mapping.amount] ?? "");
      if (parsed != null) {
        amount = parsed;
        hasAmount = true;
      }
    }

    if (mapping.date != null) {
      const d = coerceCellDate(record[mapping.date] ?? "");
      if (d) dateVotes.set(d, (dateVotes.get(d) ?? 0) + 1);
    }

    const key = name.toLocaleLowerCase("sr");
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        name,
        quantity: qty,
        amount: hasAmount ? amount : null,
        hasAmount,
        sourceRows: 1,
      });
    } else {
      existing.quantity += qty;
      existing.sourceRows += 1;
      if (hasAmount) {
        existing.amount = (existing.amount ?? 0) + (amount ?? 0);
        existing.hasAmount = true;
      }
    }
  }

  const rows: PosImportRow[] = [...byKey.values()]
    .map((acc) => ({
      name: acc.name,
      quantity: roundQty(acc.quantity),
      amount: acc.hasAmount ? roundMoney(acc.amount ?? 0) : null,
      sourceRows: acc.sourceRows,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "sr"));

  let totalQty = 0;
  let totalAmount = 0;
  let anyAmount = false;
  for (const row of rows) {
    totalQty += row.quantity;
    if (row.amount != null) {
      totalAmount += row.amount;
      anyAmount = true;
    }
  }

  let detectedSaleDate: string | null = null;
  if (dateVotes.size > 0) {
    detectedSaleDate = [...dateVotes.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  }

  return {
    rows,
    totals: {
      rowCount: rows.length,
      quantity: roundQty(totalQty),
      amount: anyAmount ? roundMoney(totalAmount) : null,
      skippedRows,
    },
    detectedSaleDate,
  };
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}
