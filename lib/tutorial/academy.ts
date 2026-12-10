/**
 * Foodrino Academy (/tutorijal): lesson grouping, glossary links and search.
 * Pure data + functions (no React, no path aliases) so node tests can import it.
 */

export type AcademyGroup = { id: string; number: string; title: string; lessons: readonly string[] };

/** The 13 tutorial lessons in their setup order, split into four modules. */
export const ACADEMY_GROUPS: readonly AcademyGroup[] = [
  { id: "osnove", number: "01", title: "Osnove Foodrino-a", lessons: ["tabla", "sastojci", "recepti", "normativi"] },
  {
    id: "zalihe",
    number: "02",
    title: "Upravljanje zalihama",
    lessons: ["skladiste", "popis", "trebovanje", "narudzbenice", "uvoz"],
  },
  { id: "kuhinja", number: "03", title: "Organizacija kuhinje", lessons: ["smena", "raspored", "otpad"] },
  { id: "admin", number: "04", title: "Administracija", lessons: ["tim"] },
];

/** Glossary terms (exact `term` strings) that belong to each lesson. A term's lesson is the first one listing it. */
export const LESSON_TERMS: Readonly<Record<string, readonly string[]>> = {
  tabla: ["Ciljni food cost"],
  sastojci: ["Sastojak", "Jedinica (JM)", "Pakovanje", "Nabavna cena", "Škart", "Stvarna cena"],
  recepti: ["Recept", "Porcija", "Trošak porcije", "Food cost %", "Marža", "PDV", "Skaler serije"],
  normativi: ["Normativ", "Neto / Bruto"],
  skladiste: ["Zaliha / Stanje", "Minimum", "Dopuna", "Otpis"],
  popis: ["Popis (inventura)", "Manjak", "Višak", "Korekcija", "Odstupanje"],
  trebovanje: ["Trebovanje", "Zahtev", "Dobavljač"],
  narudzbenice: ["Narudžbenica", "Prijem robe"],
  uvoz: ["Uvoz iz kase", "Uparivanje"],
  smena: ["Smena", "Šablon pripreme"],
  raspored: ["Raspored", "Objava rasporeda", "Satnica", "Trošak rada"],
  otpad: ["Otpis"],
  tim: ["Lokal", "Uloga", "Paket"],
};

/** First lesson that explains a glossary term, if any. */
export function termLesson(term: string): string | null {
  for (const group of ACADEMY_GROUPS) {
    for (const id of group.lessons) if (LESSON_TERMS[id]?.includes(term)) return id;
  }
  return null;
}

/** Lowercase and strip Serbian diacritics so "sk" finds "Škart" and "dj" finds "đ". */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export type LessonDoc = { id: string; title: string; summary: string; body: readonly string[] };
export type TermDoc = { term: string; definition: string };
export type SearchHit = { kind: "lesson" | "term"; id: string; title: string; snippet: string };

/**
 * Lessons and glossary terms matching `query`, best first:
 * lesson title → term name → lesson text (snippet = matching line) → term definition.
 */
export function searchAcademy(
  query: string,
  lessons: readonly LessonDoc[],
  terms: readonly TermDoc[],
  limit = 8,
): SearchHit[] {
  const q = fold(query.trim());
  if (!q) return [];
  const ranked: Array<{ rank: number; hit: SearchHit }> = [];
  for (const lesson of lessons) {
    const base = { kind: "lesson" as const, id: lesson.id, title: lesson.title };
    if (fold(lesson.title).includes(q)) {
      ranked.push({ rank: 0, hit: { ...base, snippet: lesson.summary } });
      continue;
    }
    const line = [lesson.summary, ...lesson.body].find((text) => fold(text).includes(q));
    if (line) ranked.push({ rank: 2, hit: { ...base, snippet: line } });
  }
  for (const term of terms) {
    const hit = { kind: "term" as const, id: term.term, title: term.term, snippet: term.definition };
    if (fold(term.term).includes(q)) ranked.push({ rank: 1, hit });
    else if (fold(term.definition).includes(q)) ranked.push({ rank: 3, hit });
  }
  // Array#sort is stable, so lesson order and glossary order survive within a rank.
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, limit).map((r) => r.hit);
}
