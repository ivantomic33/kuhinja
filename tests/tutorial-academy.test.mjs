import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ACADEMY_GROUPS, LESSON_TERMS, fold, searchAcademy, termLesson } from "../lib/tutorial/academy.ts";

const content = readFileSync(new URL("../content/tutorial.ts", import.meta.url), "utf8");
const lessonIds = [...content.matchAll(/^ {4}id: "([a-z]+)",$/gm)].map((m) => m[1]);
const glossaryTerms = new Set([...content.matchAll(/\{ term: "([^"]+)"/g)].map((m) => m[1]));

test("every tutorial lesson sits in exactly one Academy module, in tutorial order", () => {
  assert.equal(lessonIds.length, 13);
  assert.deepEqual(ACADEMY_GROUPS.flatMap((g) => g.lessons), lessonIds);
});

test("lesson glossary links point at real glossary terms", () => {
  for (const [lesson, terms] of Object.entries(LESSON_TERMS)) {
    assert.ok(lessonIds.includes(lesson), lesson);
    for (const term of terms) assert.ok(glossaryTerms.has(term), term);
  }
  assert.equal(termLesson("Otpis"), "skladiste");
  assert.equal(termLesson("Nepostojeći"), null);
});

test("fold ignores case and Serbian diacritics", () => {
  assert.equal(fold("Škart Đak Čaša"), "skart djak casa");
});

test("search ranks titles, then terms, then body text, then definitions", () => {
  const lessons = [
    { id: "a", title: "Popis", summary: "Brojanje.", body: ["Upiši škart."] },
    { id: "b", title: "Sastojci", summary: "Cene.", body: ["Škart % je otpad."] },
  ];
  const terms = [
    { term: "Škart", definition: "Deo koji se baci." },
    { term: "Otpis", definition: "Bačena roba, uključujući škart." },
  ];
  const hits = searchAcademy("skart", lessons, terms);
  assert.deepEqual(hits.map((h) => `${h.kind}:${h.id}`), ["term:Škart", "lesson:a", "lesson:b", "term:Otpis"]);
  assert.equal(hits[1].snippet, "Upiši škart.");
  assert.deepEqual(searchAcademy("POPIS", lessons, terms).map((h) => h.id), ["a"]);
  assert.deepEqual(searchAcademy("   ", lessons, terms), []);
  assert.equal(searchAcademy("a", lessons, terms, 1).length, 1);
});
