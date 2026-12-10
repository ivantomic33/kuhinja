/**
 * Plain-text purchase order body + WhatsApp phone normalization.
 */

export type PurchaseOrderTextInput = {
  workspaceName: string;
  orderNumber: number;
  status: string;
  supplierName: string | null;
  createdAt: Date | string;
  lines: Array<{
    name: string;
    qty: number;
    unit: string;
  }>;
};

function formatDate(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("sr-Latn", {
    dateStyle: "medium",
    timeZone: "Europe/Belgrade",
  }).format(d);
}

function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  return String(Math.round(qty * 1000) / 1000);
}

/** Digits only for wa.me (strip +, spaces, dashes, parentheses). */
export function normalizePhoneForWa(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D+/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export function waMeLink(phone: string | null | undefined): string | null {
  const digits = normalizePhoneForWa(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}`;
}

export const PO_TEMPLATE_PLACEHOLDERS = ["{dobavljac}", "{broj}", "{lokal}", "{datum}", "{stavke}"] as const;

export const DEFAULT_PO_TEMPLATE = [
  "Pozdrav {dobavljac},",
  "",
  "molimo isporuku za narudžbinu br. {broj}:",
  "{stavke}",
  "",
  "Hvala!",
  "{lokal}",
].join("\n");

function formatLines(lines: PurchaseOrderTextInput["lines"]): string {
  if (lines.length === 0) return "(nema stavki)";
  return lines
    .map((line, index) => `${index + 1}. ${line.name} — ${formatQty(line.qty)} ${line.unit}`)
    .join("\n");
}

/** Fill a supplier message template; empty/null template falls back to DEFAULT_PO_TEMPLATE. */
export function formatPurchaseOrderText(
  input: PurchaseOrderTextInput,
  template?: string | null,
): string {
  const values: Record<string, string> = {
    "{dobavljac}": input.supplierName?.trim() || "Bez dobavljača",
    "{broj}": String(input.orderNumber),
    "{lokal}": input.workspaceName || "Foodrino",
    "{datum}": formatDate(input.createdAt),
    "{stavke}": formatLines(input.lines),
  };
  const source = template?.trim() ? template : DEFAULT_PO_TEMPLATE;
  return source.replace(/\{(dobavljac|broj|lokal|datum|stavke)\}/g, (token) => values[token] ?? token);
}
