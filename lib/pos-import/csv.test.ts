import { describe, expect, it } from "vitest";
import { detectDelimiter, parseCsv, stripBom } from "@/lib/pos-import/csv";

describe("pos-import csv", () => {
  it("strips UTF-8 BOM", () => {
    expect(stripBom("\uFEFFArtikal;Kolicina")).toBe("Artikal;Kolicina");
  });

  it("detects semicolon delimiter", () => {
    expect(detectDelimiter("Artikal;Količina;Iznos\nA;1;2")).toBe(";");
  });

  it("detects tab delimiter", () => {
    expect(detectDelimiter("Artikal\tKolicina\nA\t1")).toBe("\t");
  });

  it("parses quoted fields and escaped quotes", () => {
    const table = parseCsv(
      'Artikal;Količina;Iznos\n"Sendvič ""klub""";2;"1.200,50"\nSupa;1;350\n',
    );
    expect(table.headers).toEqual(["Artikal", "Količina", "Iznos"]);
    expect(table.records[0]).toEqual(['Sendvič "klub"', "2", "1.200,50"]);
    expect(table.records[1]).toEqual(["Supa", "1", "350"]);
  });

  it("keeps commas inside quotes when delimiter is semicolon", () => {
    const table = parseCsv('Naziv;Kol\n"A, B";3\n');
    expect(table.records[0]).toEqual(["A, B", "3"]);
  });
});
