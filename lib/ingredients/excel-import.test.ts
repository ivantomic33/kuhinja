import { describe, expect, it } from "vitest";
import { detectImportColumns, parseImportPrice, parseImportUnit, planIngredientImport, sniffImportKind } from "./excel-import";

describe("Excel ingredient import (§9.10, D10)", () => {
  it("detects the template columns with Serbian headers", () => {
    expect(detectImportColumns(["Naziv", "JM", "Cena", "Dobavljač"])).toEqual({ name: 0, unit: 1, price: 2, supplier: 3 });
    expect(detectImportColumns(["Sastojak", "Jedinica", "Nabavna cena (din)"])).toEqual({ name: 0, unit: 1, price: 2, supplier: null });
    expect(detectImportColumns(["A", "B"])).toBeNull();
  });

  it("parses units and comma decimals", () => {
    expect(parseImportUnit("Kom.")).toBe("kom");
    expect(parseImportUnit("litar")).toBe("l");
    expect(parseImportUnit("tona")).toBeNull();
    expect(parseImportPrice("1.234,50")).toBe(1234.5);
    expect(parseImportPrice("899,9 din")).toBe(899.9);
    expect(parseImportPrice("12.5")).toBe(12.5);
    expect(parseImportPrice("abc")).toBeNull();
  });

  it("plans Novo / Ažurira cenu / Greška, respects the limit and is idempotent", () => {
    const plan = planIngredientImport({
      headers: ["Naziv", "JM", "Cena", "Dobavljač"],
      records: [
        ["Brašno T-400", "kg", "89,90", "Mlin"],
        ["Mleko", "l", "120", ""],
        ["Šećer", "kg", "110", "Metro"],
        ["Kajmak", "tona", "1", ""],
        ["brašno t-400", "kg", "90", ""],
        ["Ulje", "l", "250", "Metro"],
      ],
      existing: [{ id: "m", name: "Mleko", unit: "l", price: 115 }],
      suppliers: ["Mlin"],
      remaining: 2,
    });
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.rows.map((r) => r.status)).toEqual(["novo", "azurira", "novo", "greska", "greska", "limit"]);
    expect(plan.newSuppliers).toEqual(["Metro"]);
    expect(plan.counts).toMatchObject({ novo: 2, azurira: 1, greska: 2, limit: 1 });

    const again = planIngredientImport({
      headers: ["Naziv", "JM", "Cena"],
      records: [["Mleko", "l", "120"]],
      existing: [{ id: "m", name: "Mleko", unit: "l", price: 120 }],
      suppliers: [],
      remaining: Infinity,
    });
    if ("error" in again) throw new Error(again.error);
    expect(again.rows[0].status).toBe("isto");
  });

  it("checks file magic bytes", () => {
    expect(sniffImportKind("a.xlsx", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe("xlsx");
    expect(sniffImportKind("a.xlsx", new Uint8Array([0x41, 0x42, 0x43, 0x44]))).toBeNull();
    expect(sniffImportKind("a.csv", new TextEncoder().encode("Naziv;JM;Cena"))).toBe("csv");
    expect(sniffImportKind("a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBeNull();
  });
});
