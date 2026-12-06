/**
 * Minimal Markdown subset for authored articles: #/##/### headings, paragraphs,
 * "- " lists, **bold** and *italic*.
 * shortcut: no links, tables, code or nesting; switch to a real parser if articles need them.
 */

export type Inline = { text: string; bold?: boolean; italic?: boolean };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string; id: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parseMarkdown(markdown: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;

  const flush = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join(" ") });
    if (list) blocks.push({ type: "list", items: list });
    paragraph = [];
    list = null;
  };

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (!line) {
      flush();
    } else if (heading) {
      flush();
      const text = heading[2];
      blocks.push({ type: "heading", level: heading[1].length as 1 | 2 | 3, text, id: slugify(text) });
    } else if (line.startsWith("- ")) {
      if (paragraph.length) flush();
      (list ??= []).push(line.slice(2));
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

export function parseInline(text: string): Inline[] {
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("**") && part.endsWith("**") && part.length > 4
        ? { text: part.slice(2, -2), bold: true }
        : part.startsWith("*") && part.endsWith("*") && part.length > 2
          ? { text: part.slice(1, -1), italic: true }
          : { text: part },
    );
}

export function plainText(text: string): string {
  return parseInline(text).map((part) => part.text).join("");
}

/** Q&A pairs from the H3s (and their paragraphs) under the given H2. */
export function faqFromBlocks(blocks: Block[], sectionTitle: string) {
  const start = blocks.findIndex((b) => b.type === "heading" && b.level === 2 && b.text === sectionTitle);
  if (start < 0) return [];
  const items: { question: string; answer: string }[] = [];
  for (const block of blocks.slice(start + 1)) {
    if (block.type === "heading" && block.level <= 2) break;
    if (block.type === "heading") items.push({ question: block.text, answer: "" });
    else if (block.type === "paragraph" && items.length) {
      const last = items[items.length - 1];
      last.answer = [last.answer, plainText(block.text)].filter(Boolean).join(" ");
    }
  }
  return items;
}
