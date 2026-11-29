import {
  formatMoneyRsd,
  type NormRecipeResult,
} from "./calc";

export type NormativiXlsxInput = {
  venueName: string;
  from: string;
  to: string;
  includeSales: boolean;
  recipes: NormRecipeResult[];
};

/** Server-only XLSX via exceljs — one row per ingredient with dish column (Q19). */
export async function buildNormativiXlsx(
  input: NormativiXlsxInput,
): Promise<Uint8Array> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TreuPlate";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Normativi", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const baseCols = [
    { header: "Jelo", key: "dish", width: 28 },
    { header: "Sastojak", key: "ingredient", width: 24 },
    { header: "Jedinica", key: "unit", width: 10 },
    { header: "Neto", key: "net", width: 12 },
    { header: "Škart %", key: "waste", width: 10 },
    { header: "Normativ bruto", key: "gross", width: 14 },
  ];

  if (input.includeSales) {
    sheet.columns = [
      ...baseCols,
      { header: "Utrošak u periodu", key: "usage", width: 16 },
      { header: "Prodato porcija", key: "sold", width: 14 },
      { header: "Trošak porcije", key: "portionCost", width: 14 },
      { header: "Prodajna cena", key: "sell", width: 14 },
      { header: "Vrednost utroška", key: "value", width: 16 },
    ];
  } else {
    sheet.columns = [
      ...baseCols,
      { header: "Trošak porcije", key: "portionCost", width: 14 },
      { header: "Prodajna cena", key: "sell", width: 14 },
    ];
  }

  // Title row meta as sheet properties / first note
  sheet.getRow(1).font = { bold: true };

  for (const recipe of input.recipes) {
    if (recipe.lines.length === 0) {
      sheet.addRow({
        dish: recipe.name,
        ingredient: "(nema sastojaka)",
        unit: "",
        net: "",
        waste: "",
        gross: "",
        usage: "",
        sold: input.includeSales ? recipe.sold : "",
        portionCost: recipe.portionCost,
        sell: recipe.sellingPrice,
        value: "",
      });
      continue;
    }

    for (const line of recipe.lines) {
      sheet.addRow({
        dish: recipe.name,
        ingredient: line.name,
        unit: line.unit,
        net: line.net,
        waste: line.wastePercent,
        gross: line.gross,
        usage: input.includeSales ? line.usage : "",
        sold: input.includeSales ? recipe.sold : "",
        portionCost: recipe.portionCost,
        sell: recipe.sellingPrice,
        value: input.includeSales ? line.usageValue : "",
      });
    }
  }

  for (const key of ["net", "gross", "usage"] as const) {
    const col = sheet.getColumn(key);
    if (col) col.numFmt = "0.000";
  }
  for (const key of ["portionCost", "sell", "value"] as const) {
    const col = sheet.getColumn(key);
    if (col) col.numFmt = '#,##0.00" RSD"';
  }

  // Cover sheet with period meta
  const meta = workbook.addWorksheet("Meta");
  meta.columns = [
    { header: "Polje", key: "k", width: 22 },
    { header: "Vrednost", key: "v", width: 36 },
  ];
  meta.addRow({ k: "Dokument", v: "Normativ utroška" });
  meta.addRow({ k: "Lokal", v: input.venueName });
  meta.addRow({ k: "Period od", v: input.from });
  meta.addRow({ k: "Period do", v: input.to });
  meta.addRow({
    k: "Utrošak po prodaji",
    v: input.includeSales ? "da" : "ne",
  });
  meta.addRow({ k: "Broj jela", v: input.recipes.length });
  if (input.includeSales) {
    const portions = input.recipes.reduce((s, r) => s + r.sold, 0);
    const value = input.recipes.reduce((s, r) => s + r.usageValue, 0);
    meta.addRow({ k: "Porcija u periodu", v: portions });
    meta.addRow({
      k: "Vrednost utroška",
      v: `${formatMoneyRsd(value)} RSD`,
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer instanceof Uint8Array
    ? buffer
    : new Uint8Array(buffer as ArrayBuffer);
}
