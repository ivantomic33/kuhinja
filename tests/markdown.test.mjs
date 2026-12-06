import assert from "node:assert/strict";
import test from "node:test";
import { faqFromBlocks, parseInline, parseMarkdown, slugify } from "../lib/content/markdown.ts";
import { kuhinjaArticle } from "../content/articles/kuhinja-trebovanje-namernice-recenzije.ts";

test("parseMarkdown: headings, paragraphs and lists split on blank lines", () => {
  const blocks = parseMarkdown("# Naslov\n\nPrvi red\ndrugi red\n\n- a\n- b\n## Đak čita\nKraj");
  assert.deepEqual(blocks, [
    { type: "heading", level: 1, text: "Naslov", id: "naslov" },
    { type: "paragraph", text: "Prvi red drugi red" },
    { type: "list", items: ["a", "b"] },
    { type: "heading", level: 2, text: "Đak čita", id: "djak-cita" },
    { type: "paragraph", text: "Kraj" },
  ]);
});

test("parseMarkdown: list right after a paragraph starts a new block", () => {
  assert.deepEqual(parseMarkdown("Uvod:\n- x"), [
    { type: "paragraph", text: "Uvod:" },
    { type: "list", items: ["x"] },
  ]);
});

test("parseInline: bold, italic and plain text", () => {
  assert.deepEqual(parseInline("a **b** *c* d"), [
    { text: "a " },
    { text: "b", bold: true },
    { text: " " },
    { text: "c", italic: true },
    { text: " d" },
  ]);
  assert.deepEqual(parseInline("(12 × 3) + 6 − 10"), [{ text: "(12 × 3) + 6 − 10" }]);
});

test("slugify: Serbian Latin to ASCII", () => {
  assert.equal(slugify("Šta je trebovanje u kuhinji?"), "sta-je-trebovanje-u-kuhinji");
});

test("article: one H1, unique ids, five FAQ answers", () => {
  const blocks = parseMarkdown(kuhinjaArticle.body);
  const headings = blocks.filter((b) => b.type === "heading");
  assert.equal(headings.filter((h) => h.level === 1).length, 1);
  assert.equal(new Set(headings.map((h) => h.id)).size, headings.length);
  const faq = faqFromBlocks(blocks, kuhinjaArticle.faqSection);
  assert.equal(faq.length, 5);
  assert.ok(faq.every((item) => item.answer.length > 40 && !item.answer.includes("**")));
  assert.ok(kuhinjaArticle.metaTitle.length <= 60 && kuhinjaArticle.metaDescription.length <= 155);
});
