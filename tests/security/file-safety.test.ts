import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parsePosFile } from "@/lib/pos-import/parse";
import { parseXlsx } from "@/lib/pos-import/xlsx";
import { assertSafeXlsxArchive, XlsxArchiveError } from "@/lib/pos-import/zip-guard";
import { buildWasteCsv, parseWasteCsvTotal, type WasteExportRow } from "@/lib/waste/export-csv";

type Entry = { name: string; data: Uint8Array; method?: 0 | 8; declaredSize?: number; flags?: number };

/** Minimal ZIP writer (CRC left at 0 — the guard never reaches JSZip in these tests). */
function buildZip(entries: Entry[]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const method = entry.method ?? 8;
    const name = Buffer.from(entry.name, "utf8");
    const body = method === 8 ? deflateRawSync(entry.data) : Buffer.from(entry.data);
    const size = entry.declaredSize ?? entry.data.byteLength;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.flags ?? 0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.byteLength, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.byteLength, 26);
    locals.push(local, name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(entry.flags ?? 0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.byteLength, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.byteLength, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.byteLength + name.byteLength + body.byteLength;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Math.min(entries.length, 0xffff), 8);
  eocd.writeUInt16LE(Math.min(entries.length, 0xffff), 10);
  eocd.writeUInt32LE(centralDir.byteLength, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, centralDir, eocd]));
}

const zeros = (n: number) => new Uint8Array(n);
const small = { maxEntries: 10, maxUncompressedBytes: 64 * 1024 };
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("xlsx zip-bomb guard", () => {
  it("lets a real exceljs workbook through", async () => {
    const ExcelJS = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("List").addRow(["Item", "Qty", "Amount"]);
    const bytes = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    await expect(assertSafeXlsxArchive(bytes)).resolves.toBeUndefined();
  });

  it("rejects an entry that inflates past the budget even when its header lies", async () => {
    // 1 MB of zeros deflates to ~1 KB; the central directory claims 10 bytes.
    const bomb = buildZip([{ name: "xl/worksheets/sheet1.xml", data: zeros(1024 * 1024), declaredSize: 10 }]);
    expect(bomb.byteLength).toBeLessThan(4096);
    await expect(assertSafeXlsxArchive(bomb, small)).rejects.toThrow(/uncompressed size over limit/);
  });

  it("rejects a declared size over the budget without inflating", async () => {
    const zip = buildZip([{ name: "a.xml", data: zeros(10), declaredSize: 10 * 1024 * 1024 }]);
    await expect(assertSafeXlsxArchive(zip, small)).rejects.toThrow(/uncompressed size over limit/);
  });

  it("sums the budget across all entries", async () => {
    const entries = Array.from({ length: 5 }, (_, i) => ({ name: `p${i}.xml`, data: zeros(20 * 1024) }));
    await expect(assertSafeXlsxArchive(buildZip(entries), small)).rejects.toThrow(/over limit/);
  });

  it("rejects too many entries, encrypted entries, other methods and ZIP64 markers", async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ name: `f${i}`, data: zeros(1) }));
    await expect(assertSafeXlsxArchive(buildZip(many), small)).rejects.toThrow(/too many entries/);
    await expect(assertSafeXlsxArchive(buildZip([{ name: "a", data: zeros(4), flags: 1 }]))).rejects.toThrow(/encrypted/);
    await expect(assertSafeXlsxArchive(buildZip([{ name: "a", data: zeros(4), declaredSize: 0xffffffff }]))).rejects.toThrow(/zip64/);
  });

  it("rejects bytes that are not a zip at all", async () => {
    await expect(assertSafeXlsxArchive(new TextEncoder().encode("Item;Qty\nEspresso;1\n".repeat(4)))).rejects.toBeInstanceOf(XlsxArchiveError);
  });

  it("is enforced by parseXlsx and surfaces as an unreadable POS file", async () => {
    const many = buildZip(Array.from({ length: 2001 }, (_, i) => ({ name: `f${i}`, data: zeros(1), method: 0 as const })));
    await expect(parseXlsx(many, "izvestaj.xlsx")).rejects.toBeInstanceOf(XlsxArchiveError);
    const result = await parsePosFile({ fileName: "izvestaj.xlsx", bytes: many, mimeType: XLSX_MIME });
    expect(result).toMatchObject({ code: "UNREADABLE" });
  });
});

describe("waste CSV formula injection", () => {
  const row = (over: Partial<WasteExportRow>): WasteExportRow => ({
    createdAt: "2026-11-30T10:00:00Z",
    subjectName: "Paradajz",
    quantity: 1,
    unit: "kg",
    reason: "Pokvareno",
    unitCostSnapshot: 100,
    costRsd: -100,
    isCorrection: true,
    note: null,
    ...over,
  });

  it("prefixes cells that a spreadsheet would evaluate", () => {
    const csv = buildWasteCsv([
      row({ subjectName: "=HYPERLINK(\"https://evil.test\",\"klik\")", note: "@SUM(1+1)", unit: "+kg", reason: "-1" }),
      row({ note: "\t=1+1" }),
    ]);
    expect(csv).toContain("'=HYPERLINK(\"\"https://evil.test\"\",\"\"klik\"\")");
    expect(csv).toContain("'@SUM(1+1)");
    expect(csv).toContain(";'+kg;");
    expect(csv).toContain(";'-1;");
    expect(csv).toContain("'\t=1+1");
    expect(csv).not.toMatch(/;=|;@|;\+/);
  });

  it("keeps negative amounts numeric and the total parseable", () => {
    const csv = buildWasteCsv([row({}), row({ costRsd: 250, isCorrection: false })]);
    expect(csv).toContain(";-100,");
    expect(parseWasteCsvTotal(csv)).toBe(150);
  });
});
