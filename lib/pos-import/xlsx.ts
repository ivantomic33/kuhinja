import type { PosRawTable } from "@/lib/pos-import/types";
import { posImportSr } from "@/lib/i18n/pos-import";
import { assertSafeXlsxArchive } from "@/lib/pos-import/zip-guard";

export class PosImportXlsError extends Error {
  readonly code = "XLS_NOT_SUPPORTED" as const;
  constructor(message = posImportSr.errorXls) {
    super(message);
    this.name = "PosImportXlsError";
  }
}

/** OLE Compound File magic used by legacy BIFF .xls workbooks. */
function isOleCompoundDocument(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function cellToString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "object" && value !== null && "text" in value) {
    return String((value as { text: unknown }).text ?? "");
  }
  if (typeof value === "object" && value !== null && "result" in value) {
    return cellToString((value as { result: unknown }).result);
  }
  return String(value);
}

/**
 * Read the first worksheet of an .xlsx buffer into a string table.
 * Rejects legacy .xls up-front (caller should also check extension).
 */
export async function parseXlsx(
  buffer: ArrayBuffer | Uint8Array,
  fileName?: string,
): Promise<PosRawTable & { sheetName: string }> {
  const lower = (fileName ?? "").toLowerCase();
  const data =
    buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (
    (lower.endsWith(".xls") && !lower.endsWith(".xlsx")) ||
    isOleCompoundDocument(data)
  ) {
    throw new PosImportXlsError();
  }

  // Zip-bomb guard: bound entries and inflated size before exceljs loads it all into memory.
  await assertSafeXlsxArchive(data);

  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();

  // exceljs typings lag Node 22 Buffer generics; pass a plain ArrayBuffer slice.
  const arrayBuffer =
    data.byteOffset === 0 && data.byteLength === data.buffer.byteLength
      ? data.buffer
      : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  await workbook.xlsx.load(arrayBuffer as ArrayBuffer);

  const sheet =
    workbook.worksheets.find((ws) => ws.actualRowCount > 0) ??
    workbook.worksheets[0];
  if (!sheet) {
    return { headers: [], records: [], sheetName: "" };
  }

  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = Array.isArray(row.values) ? row.values : [];
    // exceljs is 1-indexed; index 0 is unused
    const cells: string[] = [];
    const last = Math.max(values.length - 1, 0);
    for (let c = 1; c <= last; c++) {
      cells.push(cellToString(values[c]));
    }
    // trim trailing empties
    while (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
    if (cells.some((c) => c.trim() !== "")) matrix.push(cells);
  });

  if (matrix.length === 0) {
    return { headers: [], records: [], sheetName: sheet.name };
  }

  const width = Math.max(...matrix.map((r) => r.length));
  const normalized = matrix.map((row) => {
    const copy = row.slice();
    while (copy.length < width) copy.push("");
    return copy;
  });
  const [headerRow, ...body] = normalized;
  return {
    headers: (headerRow ?? []).map((h) => h.trim()),
    records: body,
    sheetName: sheet.name,
  };
}
