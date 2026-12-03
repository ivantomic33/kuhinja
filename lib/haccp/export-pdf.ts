import { readFile } from "node:fs/promises";
import path from "node:path";
import { wrapText } from "@/lib/exports/files";
import { formatBelgradeDateTime } from "@/lib/waste/period";
import { HACCP_PLAN, haccpCcp, isOutOfRange, type HaccpPointType } from "./limits";

export type HaccpPdfEntry = {
  kind: "temperature" | "cleaning";
  pointType: HaccpPointType | null;
  point: string;
  temperatureC: number | null;
  correctiveAction: string | null;
  note: string | null;
  createdByName: string;
  createdAt: string;
};

export type HaccpPdfInput = {
  workspaceName: string;
  from: string;
  to: string;
  generatedAt: Date;
  entries: HaccpPdfEntry[];
};

const FONT_PATH = path.join(process.cwd(), "assets", "fonts", "NotoSans-Regular.ttf");

/** Printable A4 inspection file: HACCP plan, temperature log, cleaning log, signature. */
export async function buildHaccpPdf(input: HaccpPdfInput): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFile(FONT_PATH), { subset: true });

  const width = 595;
  const height = 842;
  const margin = 40;
  const black = rgb(0.1, 0.1, 0.1);
  const muted = rgb(0.38, 0.38, 0.4);
  const red = rgb(0.72, 0.1, 0.1);
  const line = rgb(0.75, 0.75, 0.77);
  const headFill = rgb(0.93, 0.93, 0.94);
  const bodySize = 7.5;
  const lineGap = 10;

  const temps = input.entries.filter((e) => e.kind === "temperature");
  const cleanings = input.entries.filter((e) => e.kind === "cleaning");
  const outOfRange = temps.filter((e) => isOutOfRange(e.pointType!, e.temperatureC!));

  let page = doc.addPage([width, height]);
  let y = height - margin;

  const text = (value: string, x: number, size = bodySize, color = black) =>
    page.drawText(value, { x, y, size, font, color });
  const newPage = () => {
    page = doc.addPage([width, height]);
    y = height - margin;
    text(`${input.workspaceName} · HACCP evidencija ${input.from} – ${input.to} (nastavak)`, margin, 8, muted);
    y -= 20;
  };
  const ensure = (needed: number) => {
    if (y - needed < margin + 20) newPage();
  };

  type Column = { label: string; width: number };
  function table(title: string, columns: Column[], rows: Array<{ cells: string[]; alert?: boolean }>, empty: string) {
    ensure(60);
    text(title, margin, 12);
    y -= 18;
    const drawHead = () => {
      page.drawRectangle({ x: margin, y: y - 4, width: width - margin * 2, height: 14, color: headFill });
      let x = margin + 3;
      for (const col of columns) {
        text(col.label, x, 7);
        x += col.width;
      }
      y -= 16;
    };
    drawHead();
    if (rows.length === 0) {
      text(empty, margin + 3, bodySize, muted);
      y -= 18;
      return;
    }
    for (const row of rows) {
      const wrapped = row.cells.map((cell, i) => wrapText(cell || "—", font, bodySize, columns[i].width - 6));
      const rowHeight = Math.max(...wrapped.map((lines) => lines.length)) * lineGap + 4;
      if (y - rowHeight < margin + 20) {
        newPage();
        drawHead();
      }
      let x = margin + 3;
      wrapped.forEach((lines, i) => {
        lines.forEach((value, n) => {
          page.drawText(value, { x, y: y - n * lineGap, size: bodySize, font, color: row.alert ? red : black });
        });
        x += columns[i].width;
      });
      y -= rowHeight;
      page.drawLine({ start: { x: margin, y: y + 6 }, end: { x: width - margin, y: y + 6 }, thickness: 0.4, color: line });
    }
    y -= 14;
  }

  // Header
  text(input.workspaceName || "TreuPlate", margin, 16);
  y -= 20;
  text("HACCP evidencija za sanitarnu inspekciju", margin, 11);
  y -= 14;
  const generated = formatBelgradeDateTime(input.generatedAt);
  text(`Period: ${input.from} – ${input.to} · generisano ${generated}`, margin, 8, muted);
  y -= 14;
  text(
    `Merenja temperature: ${temps.length} · van granice: ${outOfRange.length} · čišćenja: ${cleanings.length}`,
    margin,
    8,
    outOfRange.length > 0 ? red : muted,
  );
  y -= 24;

  table(
    "1. HACCP plan — kritične kontrolne tačke",
    [
      { label: "Tačka", width: 75 },
      { label: "Opasnost", width: 110 },
      { label: "Kritična granica", width: 75 },
      { label: "Praćenje", width: 110 },
      { label: "Korektivna mera", width: 145 },
    ],
    HACCP_PLAN.map((ccp) => ({ cells: [ccp.label, ccp.hazard, ccp.limitText, ccp.monitoring, ccp.corrective] })),
    "",
  );

  table(
    "2. Dnevnik temperatura",
    [
      { label: "Datum i vreme", width: 70 },
      { label: "Uređaj / proizvod", width: 95 },
      { label: "Tačka", width: 65 },
      { label: "°C", width: 35 },
      { label: "Status", width: 45 },
      { label: "Korektivna mera / napomena", width: 135 },
      { label: "Uneo", width: 70 },
    ],
    temps.map((e) => {
      const alert = isOutOfRange(e.pointType!, e.temperatureC!);
      return {
        alert,
        cells: [
          formatBelgradeDateTime(e.createdAt),
          e.point,
          haccpCcp(e.pointType!).label,
          e.temperatureC!.toFixed(1).replace(".", ","),
          alert ? "VAN GRANICE" : "OK",
          [e.correctiveAction, e.note].filter(Boolean).join(" · "),
          e.createdByName,
        ],
      };
    }),
    "Nema merenja u periodu.",
  );

  table(
    "3. Dnevnik čišćenja i dezinfekcije",
    [
      { label: "Datum i vreme", width: 80 },
      { label: "Šta je očišćeno", width: 160 },
      { label: "Napomena", width: 195 },
      { label: "Uneo", width: 80 },
    ],
    cleanings.map((e) => ({
      cells: [formatBelgradeDateTime(e.createdAt), e.point, e.note ?? "", e.createdByName],
    })),
    "Nema unosa čišćenja u periodu.",
  );

  ensure(70);
  y -= 20;
  text("Odgovorno lice: ______________________________", margin, 9);
  text("Potpis: ____________________", margin + 300, 9);
  y -= 26;
  text("Datum: ____________________", margin, 9);
  text("Pečat:", margin + 300, 9);

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Strana ${i + 1} / ${pages.length}`, { x: width - margin - 60, y: margin - 16, size: 7, font, color: muted });
  });

  return doc.save();
}
