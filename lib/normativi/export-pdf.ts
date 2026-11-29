import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  formatMoneyRsd,
  formatNormNumber,
  type NormRecipeResult,
} from "./calc";

export type NormativiPdfInput = {
  venueName: string;
  from: string;
  to: string;
  includeSales: boolean;
  generatedAt: Date;
  recipes: NormRecipeResult[];
};

const FONT_PATH = path.join(
  process.cwd(),
  "assets",
  "fonts",
  "NotoSans-Regular.ttf",
);

/** Server-only norms PDF (pdf-lib + Noto Sans, diacritics). */
export async function buildNormativiPdf(
  input: NormativiPdfInput,
): Promise<Uint8Array> {
  const { PDFDocument, rgb, StandardFonts } = await import("pdf-lib");

  const doc = await PDFDocument.create();
  const fontBytes = await readFile(FONT_PATH);
  let font: Awaited<ReturnType<typeof doc.embedFont>>;
  try {
    font = await doc.embedFont(fontBytes, { subset: true });
  } catch {
    try {
      font = await doc.embedFont(fontBytes);
    } catch {
      font = await doc.embedFont(StandardFonts.Helvetica);
    }
  }

  const margin = 40;
  const pageWidth = 595;
  const pageHeight = 842;
  const black = rgb(0.1, 0.1, 0.1);
  const muted = rgb(0.35, 0.35, 0.35);
  const line = rgb(0.75, 0.75, 0.75);
  const bodySize = 9;
  const headerSize = 8;
  const rowHeight = 14;

  const generated = new Intl.DateTimeFormat("sr-Latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Belgrade",
  }).format(input.generatedAt);

  const periodLabel = `${input.from} – ${input.to}`;

  function newPage() {
    const page = doc.addPage([pageWidth, pageHeight]);
    return { page, y: pageHeight - margin };
  }

  let { page, y } = newPage();

  const ensure = (need = 60) => {
    if (y < margin + need) {
      ({ page, y } = newPage());
    }
  };

  for (let i = 0; i < input.recipes.length; i += 1) {
    const recipe = input.recipes[i]!;
    if (i > 0) {
      ({ page, y } = newPage());
    }

    page.drawText("Normativ utroška", {
      x: margin,
      y,
      size: 10,
      font,
      color: muted,
    });
    y -= 16;
    page.drawText(recipe.name, {
      x: margin,
      y,
      size: 16,
      font,
      color: black,
      maxWidth: pageWidth - margin * 2,
    });
    y -= 18;
    page.drawText(`Jedinica: 1 porcija · ${input.venueName}`, {
      x: margin,
      y,
      size: bodySize,
      font,
      color: muted,
    });
    y -= 16;
    page.drawText(`Period: ${periodLabel} · generisano ${generated}`, {
      x: margin,
      y,
      size: headerSize,
      font,
      color: muted,
    });
    y -= 18;

    const meta: string[] = [];
    if (input.includeSales) {
      meta.push(`Prodato: ${formatMoneyRsd(recipe.sold).replace(",00", "")} por.`);
    }
    meta.push(`Trošak porcije: ${formatMoneyRsd(recipe.portionCost)} RSD`);
    meta.push(`Prodajna cena: ${formatMoneyRsd(recipe.sellingPrice)} RSD`);
    page.drawText(meta.join("  ·  "), {
      x: margin,
      y,
      size: bodySize,
      font,
      color: black,
      maxWidth: pageWidth - margin * 2,
    });
    y -= 20;

    const cols = input.includeSales
      ? [
          { label: "Sastojak", x: margin, w: 130 },
          { label: "Jed.", x: margin + 140, w: 30 },
          { label: "Neto", x: margin + 175, w: 55 },
          { label: "Škart", x: margin + 235, w: 40 },
          { label: "Bruto", x: margin + 285, w: 55 },
          { label: "Utrošak", x: margin + 350, w: 70 },
        ]
      : [
          { label: "Sastojak", x: margin, w: 160 },
          { label: "Jed.", x: margin + 170, w: 35 },
          { label: "Neto", x: margin + 215, w: 70 },
          { label: "Škart", x: margin + 295, w: 50 },
          { label: "Bruto", x: margin + 360, w: 70 },
        ];

    for (const col of cols) {
      page.drawText(col.label, {
        x: col.x,
        y,
        size: headerSize,
        font,
        color: black,
      });
    }
    y -= 4;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth - margin, y },
      thickness: 0.5,
      color: line,
    });
    y -= 12;

    if (recipe.lines.length === 0) {
      page.drawText("Nema sastojaka.", {
        x: margin,
        y,
        size: bodySize,
        font,
        color: muted,
      });
      continue;
    }

    for (const row of recipe.lines) {
      ensure(rowHeight + 8);
      const name =
        row.name.length > 28 ? `${row.name.slice(0, 27)}…` : row.name;
      const waste = `${roundWaste(row.wastePercent)}%`;
      page.drawText(name, {
        x: cols[0]!.x,
        y,
        size: bodySize,
        font,
        color: black,
        maxWidth: cols[0]!.w,
      });
      page.drawText(row.unit, {
        x: cols[1]!.x,
        y,
        size: bodySize,
        font,
        color: black,
      });
      page.drawText(formatNormNumber(row.net, row.unit), {
        x: cols[2]!.x,
        y,
        size: bodySize,
        font,
        color: black,
      });
      page.drawText(waste, {
        x: cols[3]!.x,
        y,
        size: bodySize,
        font,
        color: black,
      });
      page.drawText(formatNormNumber(row.gross, row.unit), {
        x: cols[4]!.x,
        y,
        size: bodySize,
        font,
        color: black,
      });
      if (input.includeSales && cols[5]) {
        page.drawText(formatNormNumber(row.usage, row.unit), {
          x: cols[5].x,
          y,
          size: bodySize,
          font,
          color: black,
        });
      }
      y -= rowHeight;
    }
  }

  if (input.recipes.length === 0) {
    page.drawText("Nema jela za izvoz.", {
      x: margin,
      y,
      size: bodySize,
      font,
      color: muted,
    });
  }

  return doc.save();
}

function roundWaste(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(value * 10) / 10).replace(".", ",");
}
