/** Lowercase + strip Serbian diacritics for fuzzy header matching. */
export function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const NAME_ALIASES = new Set([
  "artikal",
  "naziv",
  "proizvod",
  "item",
  "name",
  "product",
  "stavka",
  "roba",
]);

const QTY_ALIASES = new Set([
  "kolicina",
  "kol",
  "qty",
  "quantity",
  "qnt",
  "kom",
  "komada",
  "broj",
]);

const AMOUNT_ALIASES = new Set([
  "iznos",
  "ukupno",
  "vrednost",
  "total",
  "amount",
  "suma",
  "cena",
  "promet",
  "vred",
]);

const DATE_ALIASES = new Set([
  "datum",
  "date",
  "dan",
  "datum prodaje",
  "sale date",
]);

function matchesAlias(normalized: string, aliases: Set<string>): boolean {
  if (aliases.has(normalized)) return true;
  // Allow "kolicina (kom)" style headers.
  const first = normalized.split(" ")[0] ?? "";
  return aliases.has(first);
}

export function isNameHeader(header: string): boolean {
  return matchesAlias(normalizeHeader(header), NAME_ALIASES);
}

export function isQtyHeader(header: string): boolean {
  return matchesAlias(normalizeHeader(header), QTY_ALIASES);
}

export function isAmountHeader(header: string): boolean {
  return matchesAlias(normalizeHeader(header), AMOUNT_ALIASES);
}

export function isDateHeader(header: string): boolean {
  return matchesAlias(normalizeHeader(header), DATE_ALIASES);
}
