import { z } from "zod";
import { ingredientUnitSchema } from "@/lib/schemas/domain";

/**
 * Sastojci import from Excel/CSV (§9.10, D10). Pure planning: header
 * detection, row validation and the Novo / Ažurira cenu / Greška preview.
 * The route handler re-plans against the database on commit (never trusts
 * the client preview) and never deletes anything.
 */
export const EXCEL_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const EXCEL_IMPORT_MAX_ROWS = 2000;

export type ImportUnit = z.infer<typeof ingredientUnitSchema>;

export type ImportColumns = { name: number; unit: number; price: number; supplier: number | null };

export const normImportText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "dj")
    .trim()
    .toLowerCase();

const HEADER_ALIASES: Record<keyof ImportColumns, string[]> = {
  name: ["naziv", "sastojak", "naziv sastojka", "artikal", "name"],
  unit: ["jm", "j.m.", "jedinica", "jedinica mere", "unit"],
  price: ["cena", "nabavna cena", "nabavna cena (din)", "cena (din)", "price"],
  supplier: ["dobavljac", "dobavljac (nije obavezno)", "supplier"],
};

export function detectImportColumns(headers: readonly string[]): ImportColumns | null {
  const normalized = headers.map((h) => normImportText(h));
  const find = (key: keyof ImportColumns) => normalized.findIndex((h) => HEADER_ALIASES[key].includes(h));
  const name = find("name");
  const unit = find("unit");
  const price = find("price");
  if (name < 0 || unit < 0 || price < 0) return null;
  const supplier = find("supplier");
  return { name, unit, price, supplier: supplier < 0 ? null : supplier };
}

const UNIT_ALIASES: Record<string, ImportUnit> = {
  g: "g", gr: "g", gram: "g", grama: "g",
  kg: "kg", kilogram: "kg", kgr: "kg",
  ml: "ml", mililitar: "ml",
  l: "l", lit: "l", litar: "l", litra: "l", lt: "l",
  kom: "kom", "kom.": "kom", komad: "kom", kos: "kom", pcs: "kom",
  pak: "pak", "pak.": "pak", pakovanje: "pak",
};

export function parseImportUnit(raw: string): ImportUnit | null {
  return UNIT_ALIASES[normImportText(raw)] ?? null;
}

/** "1.234,50" / "1234.5" / "1 234,5" → number; null when not a number. */
export function parseImportPrice(raw: string): number | null {
  let s = raw.replace(/\s|din|rsd/gi, "").trim();
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

const rowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  unit: ingredientUnitSchema,
  price: z.number().finite().min(0).max(99_999_999),
  supplier: z.string().trim().max(120).nullable(),
});

export type ImportStatus = "novo" | "azurira" | "isto" | "greska" | "limit";

export type ImportPreviewRow = {
  line: number;
  name: string;
  unit: string;
  price: number | null;
  supplier: string | null;
  status: ImportStatus;
  error?: string;
  oldPrice?: number;
  existingId?: string;
};

export type ExistingIngredient = { id: string; name: string; unit: string; price: number };

export type ImportPlan = {
  rows: ImportPreviewRow[];
  counts: Record<ImportStatus, number>;
  newSuppliers: string[];
};

export function planIngredientImport(input: {
  headers: readonly string[];
  records: readonly string[][];
  existing: readonly ExistingIngredient[];
  suppliers: readonly string[];
  /** Remaining slots for new ingredients (Infinity when unlimited). */
  remaining: number;
}): ImportPlan | { error: "NO_COLUMNS" | "NO_ROWS" | "TOO_MANY_ROWS" } {
  const columns = detectImportColumns(input.headers);
  if (!columns) return { error: "NO_COLUMNS" };
  const records = input.records.filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""));
  if (records.length === 0) return { error: "NO_ROWS" };
  if (records.length > EXCEL_IMPORT_MAX_ROWS) return { error: "TOO_MANY_ROWS" };

  const byName = new Map(input.existing.map((e) => [e.name.trim().toLocaleLowerCase("sr-Latn"), e]));
  const knownSuppliers = new Set(input.suppliers.map((s) => s.trim().toLocaleLowerCase("sr-Latn")));
  const seen = new Set<string>();
  const newSuppliers = new Map<string, string>();
  let remaining = input.remaining;
  const rows: ImportPreviewRow[] = [];

  records.forEach((record, index) => {
    const cell = (i: number | null) => (i == null ? "" : String(record[i] ?? "").trim());
    const rawName = cell(columns.name);
    const rawUnit = cell(columns.unit);
    const price = parseImportPrice(cell(columns.price));
    const supplierRaw = cell(columns.supplier);
    const base = { line: index + 2, name: rawName, unit: rawUnit, price, supplier: supplierRaw || null };
    const parsed = rowSchema.safeParse({ name: rawName, unit: parseImportUnit(rawUnit), price, supplier: supplierRaw || null });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.path[0];
      const error = issue === "name" ? "Naziv je obavezan (do 120 znakova)."
        : issue === "unit" ? "Nepoznata jedinica (g, kg, ml, l, kom, pak)."
        : issue === "price" ? "Cena mora biti broj ≥ 0."
        : "Neispravan red.";
      rows.push({ ...base, status: "greska", error });
      return;
    }
    const row = parsed.data;
    const key = row.name.toLocaleLowerCase("sr-Latn");
    if (seen.has(key)) {
      rows.push({ ...base, unit: row.unit, status: "greska", error: "Isti naziv se ponavlja u tabeli." });
      return;
    }
    seen.add(key);
    const existing = byName.get(key);
    if (existing) {
      if (existing.unit !== row.unit) {
        rows.push({ ...base, unit: row.unit, status: "greska", error: `Postojeći sastojak je u jedinici ${existing.unit}.`, existingId: existing.id });
        return;
      }
      const same = Math.abs(existing.price - row.price) < 0.005;
      rows.push({ ...base, name: existing.name, unit: row.unit, price: row.price, status: same ? "isto" : "azurira", oldPrice: existing.price, existingId: existing.id });
      return;
    }
    if (remaining <= 0) {
      rows.push({ ...base, unit: row.unit, price: row.price, status: "limit" });
      return;
    }
    remaining -= 1;
    if (row.supplier && !knownSuppliers.has(row.supplier.toLocaleLowerCase("sr-Latn"))) {
      newSuppliers.set(row.supplier.toLocaleLowerCase("sr-Latn"), row.supplier);
    }
    rows.push({ ...base, name: row.name, unit: row.unit, price: row.price, supplier: row.supplier, status: "novo" });
  });

  const counts: Record<ImportStatus, number> = { novo: 0, azurira: 0, isto: 0, greska: 0, limit: 0 };
  for (const row of rows) counts[row.status] += 1;
  return { rows, counts, newSuppliers: [...newSuppliers.values()] };
}

/** Magic bytes: XLSX is a ZIP ("PK\x03\x04"); CSV must be text without NUL bytes. */
export function sniffImportKind(fileName: string, bytes: Uint8Array): "xlsx" | "csv" | null {
  const lower = fileName.toLowerCase();
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (lower.endsWith(".xlsx")) return isZip ? "xlsx" : null;
  if (lower.endsWith(".csv")) {
    const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
    return sample.includes(0) ? null : "csv";
  }
  return null;
}
