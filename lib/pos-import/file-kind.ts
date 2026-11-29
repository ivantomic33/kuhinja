/** Client-safe POS file-kind detection (no Node APIs). */

export type PosFileKind = "csv" | "xlsx" | "xls" | "unknown";

export function detectPosFileKind(
  fileName: string,
  mimeType?: string | null,
): PosFileKind {
  const lower = fileName.trim().toLowerCase();
  const mime = (mimeType ?? "").toLowerCase();

  if (lower.endsWith(".xlsx")) return "xlsx";
  if (lower.endsWith(".xls")) return "xls";
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return "csv";

  if (
    mime.includes("spreadsheetml") ||
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return "xlsx";
  }
  if (mime === "application/vnd.ms-excel") {
    // Ambiguous: browsers sometimes send this for xlsx too — prefer extension.
    return "xls";
  }
  if (
    mime === "text/csv" ||
    mime === "application/csv" ||
    mime === "text/plain"
  ) {
    return "csv";
  }
  return "unknown";
}

export function isLegacyXlsFile(
  fileName: string,
  mimeType?: string | null,
): boolean {
  return detectPosFileKind(fileName, mimeType) === "xls";
}
