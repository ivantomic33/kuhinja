/**
 * Make supabase/migrations.sql safe to re-run on an existing DB:
 * - create trigger -> create or replace trigger (line-start only)
 * - ensure drop policy if exists before create policy
 * - ensure drop trigger if exists remains compatible with OR REPLACE
 */
import fs from "node:fs";
import path from "node:path";

const target = path.resolve("supabase/migrations.sql");
const original = fs.readFileSync(target, "utf8");
const lines = original.split(/\r?\n/);
const out = [];

function policyNameAndTable(createIdx) {
  const createLine = lines[createIdx];
  const nameMatch = createLine.match(/^create policy\s+"([^"]+)"/i);
  if (!nameMatch) return null;
  const name = nameMatch[1];

  // Common form:
  // create policy "Name"
  //   on public.table
  for (let j = createIdx + 1; j < Math.min(lines.length, createIdx + 6); j++) {
    const onMatch = lines[j].match(/^\s*on\s+([a-zA-Z0-9_."]+)/i);
    if (onMatch) {
      return { name, table: onMatch[1] };
    }
  }

  // One-line form: create policy "Name" on public.table ...
  const inline = createLine.match(
    /^create policy\s+"([^"]+)"\s+on\s+([a-zA-Z0-9_."]+)/i
  );
  if (inline) return { name: inline[1], table: inline[2] };

  return { name, table: null };
}

for (let i = 0; i < lines.length; i++) {
  let line = lines[i];

  // Triggers: only real DDL at line start (skip dynamic SQL strings)
  if (/^create trigger\b/i.test(line) && !/^create or replace trigger\b/i.test(line)) {
    line = line.replace(/^create trigger\b/i, "create or replace trigger");
  }

  if (/^create policy\b/i.test(line)) {
    const info = policyNameAndTable(i);
    if (info?.name && info?.table) {
      const dropLine = `drop policy if exists "${info.name}" on ${info.table};`;
      // Skip if the previous non-empty line is already this drop
      let prev = out.length - 1;
      while (prev >= 0 && out[prev].trim() === "") prev--;
      const already =
        prev >= 0 &&
        out[prev].trim().toLowerCase() === dropLine.trim().toLowerCase();
      if (!already) {
        out.push(dropLine);
      }
    }
  }

  out.push(line);
}

const next = out.join("\n");
if (next === original) {
  console.log("No changes needed:", target);
} else {
  fs.writeFileSync(target, next, "utf8");
  console.log("Updated:", target);
  console.log("Bytes:", original.length, "->", next.length);
}
