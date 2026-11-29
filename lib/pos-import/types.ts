/** One aggregated line from a POS daily report. */
export type PosImportRow = {
  /** Display name as it appears in the file (trimmed). */
  name: string;
  /** Sum of quantities for this name. */
  quantity: number;
  /** Sum of line amounts when the amount column exists; otherwise null. */
  amount: number | null;
  /** How many source rows folded into this line. */
  sourceRows: number;
};

export type PosImportTotals = {
  rowCount: number;
  quantity: number;
  amount: number | null;
  skippedRows: number;
};

export type PosImportParseResult = {
  fileName: string;
  sha256: string;
  rows: PosImportRow[];
  totals: PosImportTotals;
  /** ISO date (YYYY-MM-DD) guessed from file content or name, if any. */
  detectedSaleDate: string | null;
  /** Delimiter / sheet meta for debugging. */
  meta: {
    format: "csv" | "xlsx";
    delimiter?: string;
    sheetName?: string;
    headers: string[];
    mapping: PosColumnMapping;
  };
};

export type PosColumnMapping = {
  name: number;
  quantity: number;
  amount: number | null;
  date: number | null;
};

export type PosFormatMode = "auto" | "columns";

export type PosRawTable = {
  headers: string[];
  /** Data rows as string cells (same width as headers). */
  records: string[][];
};
