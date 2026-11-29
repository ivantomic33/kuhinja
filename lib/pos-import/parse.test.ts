import { describe, expect, it } from "vitest";
import { detectColumns } from "@/lib/pos-import/columns";
import { aggregatePosTable } from "@/lib/pos-import/aggregate";
import { parseCsv } from "@/lib/pos-import/csv";
import { parsePosNumber } from "@/lib/pos-import/numbers";
import {
  isParsePosFileError,
  parsePosFile,
  POS_IMPORT_MAX_BYTES,
} from "@/lib/pos-import/parse";
import { posImportSr } from "@/lib/i18n/pos-import";
import { parseXlsx, PosImportXlsError } from "@/lib/pos-import/xlsx";

describe("pos number parsing", () => {
  it("reads Serbian decimal comma and thousand dots", () => {
    expect(parsePosNumber("1.234,50")).toBe(1234.5);
    expect(parsePosNumber("12,5")).toBe(12.5);
    expect(parsePosNumber("1,234.50")).toBe(1234.5);
  });
});

describe("column detection + aggregation", () => {
  it("detects diacritic-insensitive headers and aggregates by name", () => {
    const csv = [
      "\uFEFFArtikal;Količina;Iznos",
      "Supa;2;500,00",
      "supa;1;250,00",
      ";0;0",
      "Hleb;-1;10",
      "Pita;3;900",
    ].join("\n");
    const table = parseCsv(csv);
    const mapping = detectColumns(table.headers);
    expect(mapping).toEqual({ name: 0, quantity: 1, amount: 2, date: null });
    const agg = aggregatePosTable(table, mapping!);
    expect(agg.rows).toEqual([
      { name: "Pita", quantity: 3, amount: 900, sourceRows: 1 },
      { name: "Supa", quantity: 3, amount: 750, sourceRows: 2 },
    ]);
    expect(agg.totals.rowCount).toBe(2);
    expect(agg.totals.skippedRows).toBe(2);
  });

  it("accepts Naziv / Kol / Ukupno aliases", () => {
    const mapping = detectColumns(["NAZIV", "KOL", "UKUPNO"]);
    expect(mapping).toMatchObject({ name: 0, quantity: 1, amount: 2 });
  });
});

describe("parsePosFile", () => {
  it("parses CSV end-to-end with sha256", async () => {
    const text = "Proizvod;Qty;Total\nKafa;2;300\nKafa;1;150\n";
    const bytes = new TextEncoder().encode(text);
    const result = await parsePosFile({
      fileName: "dnevni.csv",
      bytes,
      mimeType: "text/csv",
    });
    expect(isParsePosFileError(result)).toBe(false);
    if (isParsePosFileError(result)) return;
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      name: "Kafa",
      quantity: 3,
      amount: 450,
    });
    expect(result.sha256).toHaveLength(64);
    expect(result.totals.rowCount).toBe(1);
  });

  it("rejects files over 5 MB", async () => {
    const bytes = new Uint8Array(POS_IMPORT_MAX_BYTES + 1);
    const result = await parsePosFile({
      fileName: "big.csv",
      bytes,
      mimeType: "text/csv",
    });
    expect(result).toMatchObject({ code: "TOO_LARGE" });
  });

  it("rejects .xls with a save-as-xlsx message", async () => {
    const result = await parsePosFile({
      fileName: "old.xls",
      bytes: new Uint8Array([1, 2, 3]),
      mimeType: "application/vnd.ms-excel",
    });
    expect(result).toMatchObject({
      code: "XLS_NOT_SUPPORTED",
      message: posImportSr.errorXls,
    });
  });

  it("rejects OLE compound files even when named .xlsx", async () => {
    const ole = new Uint8Array([
      0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
    ]);
    await expect(parseXlsx(ole, "izvestaj.xlsx")).rejects.toBeInstanceOf(
      PosImportXlsError,
    );
    const result = await parsePosFile({
      fileName: "izvestaj.xlsx",
      bytes: ole,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(result).toMatchObject({
      code: "XLS_NOT_SUPPORTED",
      message: posImportSr.errorXls,
    });
  });

  it("parses an xlsx fixture built with exceljs", async () => {
    const ExcelJS = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Izvestaj");
    ws.addRow(["Item", "Qty", "Amount"]);
    ws.addRow(["Espresso", 2, 400]);
    ws.addRow(["Espresso", 1, 200]);
    ws.addRow(["Čaj", 4, 600]);
    const buffer = await wb.xlsx.writeBuffer();
    const bytes = new Uint8Array(buffer as ArrayBuffer);

    const table = await parseXlsx(bytes, "izvestaj.xlsx");
    expect(table.headers[0]).toBe("Item");
    expect(table.records).toHaveLength(3);

    const result = await parsePosFile({
      fileName: "izvestaj.xlsx",
      bytes,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(isParsePosFileError(result)).toBe(false);
    if (isParsePosFileError(result)) return;
    expect(result.rows).toEqual([
      { name: "Čaj", quantity: 4, amount: 600, sourceRows: 1 },
      { name: "Espresso", quantity: 3, amount: 600, sourceRows: 2 },
    ]);
  });
});
