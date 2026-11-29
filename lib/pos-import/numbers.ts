/**
 * Parse quantities / money from Serbian or plain decimal strings.
 * Supports: "1.234,50", "1234,50", "1,234.50", "1234.50", "1 234,50".
 */
export function parsePosNumber(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  // Strip currency crumbs and spaces (incl. NBSP).
  s = s.replace(/\s/g, "").replace(/[^\d,.\-]/g, "");
  if (!s || s === "-" || s === "," || s === ".") return null;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    // Last separator is the decimal mark.
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    if (lastComma > lastDot) {
      // 1.234,50
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // 1,234.50
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    // 1234,50 or 1,234 (ambiguous) — treat comma as decimal when ≤2 fraction digits.
    const parts = s.split(",");
    if (parts.length === 2 && (parts[1]?.length ?? 0) <= 2) {
      s = `${parts[0]}.${parts[1]}`;
    } else {
      s = s.replace(/,/g, "");
    }
  }
  // else only dots: 1234.50 or 1.234 — if single group of 3 digits after last dot and no other dots as thousands... keep as-is (JS parse).

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return n;
}
