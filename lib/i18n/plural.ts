/**
 * Serbian (Latin) plural picker.
 * one  — 1, 21, 31… (not 11)
 * few  — 2–4, 22–24… (not 12–14)
 * many — 0, 5–20, 25–30…
 */
export function pluralSr(
  n: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(Math.trunc(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;

  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
