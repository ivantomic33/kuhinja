import type { PosRawTable } from "@/lib/pos-import/types";

const BOM = "\uFEFF";

/** Strip UTF-8 BOM if present. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff || text.startsWith(BOM)
    ? text.slice(1)
    : text;
}

/**
 * RFC 4180-ish CSV parser.
 * Supports CRLF/LF, quoted fields, escaped quotes (""), and delimiter detection.
 */
export function parseCsv(text: string): PosRawTable {
  const source = stripBom(text);
  const delimiter = detectDelimiter(source);
  const rows = parseCsvRows(source, delimiter);
  if (rows.length === 0) {
    return { headers: [], records: [] };
  }
  const width = Math.max(...rows.map((r) => r.length), 0);
  const normalized = rows.map((row) => {
    const copy = row.slice();
    while (copy.length < width) copy.push("");
    return copy;
  });
  const [headerRow, ...body] = normalized;
  return {
    headers: (headerRow ?? []).map((h) => h.trim()),
    records: body,
  };
}

export function detectDelimiter(text: string): string {
  // Inspect the first non-empty logical line (respect quotes loosely for scoring).
  const sample = firstLogicalLine(text);
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let inQuotes = false;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i]!;
    if (ch === '"') {
      if (inQuotes && sample[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch in counts) counts[ch]! += 1;
  }
  // Prefer semicolon (common in Serbian exports), then tab, then comma.
  const ranked: Array<[string, number]> = [
    [";", counts[";"]!],
    ["\t", counts["\t"]!],
    [",", counts[","]!],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  if (ranked[0]![1] > 0) return ranked[0]![0];
  return ";";
}

function firstLogicalLine(text: string): string {
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && (ch === "\n" || ch === "\r")) {
      return text.slice(0, i);
    }
  }
  return text;
}

export function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    // Skip completely empty trailing lines.
    if (row.length === 1 && row[0] === "" && rows.length > 0) {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === delimiter) {
      pushField();
      continue;
    }
    if (ch === "\r") {
      pushField();
      pushRow();
      if (text[i + 1] === "\n") i += 1;
      continue;
    }
    if (ch === "\n") {
      pushField();
      pushRow();
      continue;
    }
    field += ch;
  }

  // Last field/row
  if (field.length > 0 || row.length > 0 || inQuotes) {
    pushField();
    pushRow();
  }

  return rows;
}
