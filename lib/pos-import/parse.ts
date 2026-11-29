import { createHash } from "node:crypto";
import { detectColumns } from "@/lib/pos-import/columns";
import { parseCsv, detectDelimiter, stripBom } from "@/lib/pos-import/csv";
import { aggregatePosTable } from "@/lib/pos-import/aggregate";
import { detectDateFromFileName } from "@/lib/pos-import/date";
import {
  detectPosFileKind,
  type PosFileKind,
} from "@/lib/pos-import/file-kind";
import { parseXlsx, PosImportXlsError } from "@/lib/pos-import/xlsx";
import { posImportSr } from "@/lib/i18n/pos-import";
import type {
  PosFormatMode,
  PosImportParseResult,
  PosRawTable,
} from "@/lib/pos-import/types";

export type { PosFormatMode } from "@/lib/pos-import/types";
export {
  detectPosFileKind,
  isLegacyXlsFile,
  type PosFileKind,
} from "@/lib/pos-import/file-kind";

export const POS_IMPORT_MAX_BYTES = 5 * 1024 * 1024;

export function isAllowedPosMime(
  kind: PosFileKind,
  mimeType?: string | null,
): boolean {
  if (kind === "unknown" || kind === "xls") return false;
  const mime = (mimeType ?? "").toLowerCase().trim();
  if (!mime || mime === "application/octet-stream") return true;
  if (kind === "csv") {
    return (
      mime === "text/csv" ||
      mime === "application/csv" ||
      mime === "text/plain" ||
      mime === "application/vnd.ms-excel" ||
      mime.startsWith("text/")
    );
  }
  return (
    mime ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "application/zip" ||
    mime === "application/octet-stream"
  );
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type ParsePosFileInput = {
  fileName: string;
  bytes: Uint8Array;
  mimeType?: string | null;
  formatMode?: PosFormatMode;
};

export type ParsePosFileError = {
  code:
    | "TOO_LARGE"
    | "UNSUPPORTED"
    | "XLS_NOT_SUPPORTED"
    | "UNREADABLE"
    | "NO_COLUMNS"
    | "NO_ROWS";
  message: string;
};

export async function parsePosFile(
  input: ParsePosFileInput,
): Promise<PosImportParseResult | ParsePosFileError> {
  const { fileName, bytes, mimeType, formatMode = "auto" } = input;

  if (bytes.byteLength > POS_IMPORT_MAX_BYTES) {
    return { code: "TOO_LARGE", message: posImportSr.errorTooLarge };
  }

  const kind = detectPosFileKind(fileName, mimeType);
  if (kind === "xls") {
    return { code: "XLS_NOT_SUPPORTED", message: posImportSr.errorXls };
  }
  if (kind === "unknown" || !isAllowedPosMime(kind, mimeType)) {
    return { code: "UNSUPPORTED", message: posImportSr.errorUnsupported };
  }

  let table: PosRawTable;
  let sheetName: string | undefined;
  let delimiter: string | undefined;

  try {
    if (kind === "csv") {
      const text = new TextDecoder("utf-8").decode(bytes);
      delimiter = detectDelimiter(stripBom(text));
      table = parseCsv(text);
    } else {
      const parsed = await parseXlsx(bytes, fileName);
      table = { headers: parsed.headers, records: parsed.records };
      sheetName = parsed.sheetName;
    }
  } catch (err) {
    if (err instanceof PosImportXlsError) {
      return { code: "XLS_NOT_SUPPORTED", message: err.message };
    }
    return { code: "UNREADABLE", message: posImportSr.errorUnreadable };
  }

  const mapping = detectColumns(table.headers, formatMode);
  if (!mapping) {
    return { code: "NO_COLUMNS", message: posImportSr.errorNoColumns };
  }

  const aggregated = aggregatePosTable(table, mapping);
  if (aggregated.rows.length === 0) {
    return { code: "NO_ROWS", message: posImportSr.errorNoRows };
  }

  const detectedSaleDate =
    aggregated.detectedSaleDate ?? detectDateFromFileName(fileName);

  return {
    fileName,
    sha256: sha256Hex(bytes),
    rows: aggregated.rows,
    totals: aggregated.totals,
    detectedSaleDate,
    meta: {
      format: kind,
      delimiter,
      sheetName,
      headers: table.headers,
      mapping,
    },
  };
}

export function isParsePosFileError(
  value: PosImportParseResult | ParsePosFileError,
): value is ParsePosFileError {
  return "code" in value && "message" in value && !("rows" in value);
}
